import { auth } from '@insforge/nextjs/server';
import { createClient } from '@insforge/sdk';
import { NextResponse, NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
    try {
        const { token, userId } = await auth();
        console.log('Auth check:', { hasToken: !!token, userId });

        if (!token || !userId) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        console.log('Request body:', body);
        const { topic } = body;

        if (!topic) {
            return NextResponse.json({ error: 'Topic is required' }, { status: 400 });
        }

        const baseUrl = process.env.NEXT_PUBLIC_INSFORGE_BASE_URL;
        console.log('Base URL check:', baseUrl);

        // Create InsForge client with user's token
        const insforge = createClient({
            baseUrl: baseUrl!,
            edgeFunctionToken: token,
        });

        // Request AI for content ideas
        console.log('Requesting AI completion...');
        const completion = await insforge.ai.chat.completions.create({
            model: 'openai/gpt-4o-mini',
            messages: [
                {
                    role: 'system',
                    content: 'You are a strategic content planner for creators. Generate a structured set of 5 content ideas based on the user topic. Each idea should have a Title, Hook, and Description. Return as JSON array named "ideas".',
                },
                {
                    role: 'user',
                    content: `Topic: ${topic}`,
                },
            ],
        });

        const content = completion.choices[0].message.content;
        console.log('Raw AI content received');

        // Strip markdown if present
        const jsonString = content.replace(/```json\n?|```/g, '').trim();
        let ideas;
        try {
            const aiResponse = JSON.parse(jsonString);
            ideas = aiResponse.ideas || aiResponse;
            console.log('Parsed ideas successfully');
        } catch (parseError) {
            console.error('JSON Parse Error:', parseError, 'Raw content:', content);
            throw new Error('Failed to parse AI response');
        }

        // Save to database
        console.log('Saving to database...');
        const { data, error } = await insforge.database
            .from('content_plans')
            .insert({
                user_id: userId,
                topic,
                content: ideas,
            })
            .select()
            .single();

        if (error) {
            console.error('Database Error:', error);
            throw error;
        }

        console.log('Plan saved successfully:', data.id);
        return NextResponse.json({ success: true, data });
    } catch (error: any) {
        console.error('GENERATE_API_ERROR:', error);
        return NextResponse.json({
            error: error.message || 'Internal server error',
            details: error.details || undefined
        }, { status: 500 });
    }
}
