'use client';

import { useState, useEffect } from 'react';
import { useUser, UserButton } from '@insforge/nextjs';
import { insforge } from '@/lib/insforge';
import { Plus, Loader2, Share2, Trash2, ExternalLink, PenTool, LayoutDashboard } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

interface ContentPlan {
    id: string;
    topic: string;
    content: any[];
    is_public: boolean;
    created_at: string;
}

export default function Dashboard() {
    const { user, isLoaded } = useUser();
    const [plans, setPlans] = useState<ContentPlan[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [topic, setTopic] = useState('');
    const [selectedPlan, setSelectedPlan] = useState<ContentPlan | null>(null);

    // Fetch plans
    const fetchPlans = async () => {
        if (!user) return;
        const { data, error } = await insforge.database
            .from('content_plans')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (data) setPlans(data);
    };

    useEffect(() => {
        if (!isLoaded || !user) return;

        fetchPlans();

        const channel = `plan:${user.id}`;
        const handler = (payload: any) => {
            if (payload.user_id === user.id) {
                fetchPlans();
            }
        };

        const startRealtime = async () => {
            try {
                await insforge.realtime.connect();
                await insforge.realtime.subscribe(channel);
                insforge.realtime.on('plan_updated', handler);
            } catch (err) {
                console.error('Realtime setup failed:', err);
            }
        };

        startRealtime();

        return () => {
            const stopRealtime = async () => {
                insforge.realtime.off('plan_updated', handler);
                await insforge.realtime.unsubscribe(channel);
                // Only disconnect if no other subscriptions exist (optional, but safer here)
                if (insforge.realtime.getSubscribedChannels().length === 0) {
                    insforge.realtime.disconnect();
                }
            };
            stopRealtime();
        };
    }, [user, isLoaded]);

    const handleGenerate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!topic) return;
        setIsGenerating(true);
        try {
            const res = await fetch('/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topic }),
            });
            const result = await res.json();
            if (result.success) {
                setTopic('');
                setSelectedPlan(result.data);
            } else {
                alert('Generation failed: ' + (result.error || 'Unknown error'));
            }
        } catch (err: any) {
            console.error(err);
            alert('Error: ' + err.message);
        } finally {
            setIsGenerating(false);
        }
    };

    const deletePlan = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const { error } = await insforge.database
            .from('content_plans')
            .delete()
            .eq('id', id);
        if (!error) {
            if (selectedPlan?.id === id) setSelectedPlan(null);
            fetchPlans();
        }
    };

    const togglePublic = async (plan: ContentPlan, e: React.MouseEvent) => {
        e.stopPropagation();
        const { data, error } = await insforge.database
            .from('content_plans')
            .update({ is_public: !plan.is_public })
            .eq('id', plan.id)
            .select()
            .single();
        if (data) {
            setSelectedPlan(data);
            fetchPlans();
        }
    };

    if (!isLoaded) return <div className="h-screen w-screen flex items-center justify-center bg-background"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

    return (
        <div className="min-h-screen bg-[#050505] flex flex-col md:flex-row h-screen overflow-hidden">
            {/* Sidebar */}
            <aside className="w-full md:w-80 bg-[#0A0A0A] border-r border-white/5 flex flex-col">
                <div className="p-6 flex items-center justify-between border-b border-white/5">
                    <div className="flex items-center gap-2">
                        <LayoutDashboard className="w-5 h-5 text-primary" />
                        <span className="font-bold text-lg">My Plans</span>
                    </div>
                    <UserButton />
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                    {plans.map((plan) => (
                        <button
                            key={plan.id}
                            onClick={() => setSelectedPlan(plan)}
                            className={cn(
                                "w-full text-left p-4 rounded-2xl transition-all group relative border border-transparent",
                                selectedPlan?.id === plan.id
                                    ? "bg-primary/10 border-primary/20 text-primary"
                                    : "hover:bg-white/5 text-muted-foreground"
                            )}
                        >
                            <div className="flex justify-between items-start gap-2">
                                <span className="font-medium truncate">{plan.topic}</span>
                                <Trash2
                                    className="w-4 h-4 opacity-0 group-hover:opacity-40 hover:!opacity-100 transition-opacity"
                                    onClick={(e) => deletePlan(plan.id, e)}
                                />
                            </div>
                            <div className="text-[10px] mt-1 opacity-60">
                                {new Date(plan.created_at).toLocaleDateString()}
                            </div>
                        </button>
                    ))}
                </div>

                <div className="p-4 bg-[#080808] border-t border-white/5">
                    <form onSubmit={handleGenerate} className="space-y-3">
                        <div className="relative">
                            <input
                                type="text"
                                placeholder="Topic: Creator Economy..."
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                className="w-full h-12 bg-white/5 border border-white/10 rounded-xl px-4 text-sm focus:outline-none focus:border-primary/50 transition-colors pr-10"
                            />
                            <PenTool className="absolute right-3 top-3.5 w-5 h-5 opacity-20" />
                        </div>
                        <button
                            disabled={isGenerating || !topic}
                            className="w-full h-12 bg-primary text-primary-foreground rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/10"
                        >
                            {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4" /> New Plan</>}
                        </button>
                    </form>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 bg-[#050505] overflow-y-auto relative">
                <AnimatePresence mode="wait">
                    {selectedPlan ? (
                        <motion.div
                            key={selectedPlan.id}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="p-8 md:p-12 max-w-4xl mx-auto"
                        >
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
                                <div>
                                    <h1 className="text-4xl font-extrabold mb-2">{selectedPlan.topic}</h1>
                                    <p className="text-muted-foreground">Generated Strategy & Ideas</p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={(e) => togglePublic(selectedPlan, e)}
                                        className={cn(
                                            "px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 border transition-colors",
                                            selectedPlan.is_public
                                                ? "bg-green-500/10 border-green-500/20 text-green-500"
                                                : "bg-white/5 border-white/10 text-muted-foreground"
                                        )}
                                    >
                                        <Share2 className="w-3 h-3" /> {selectedPlan.is_public ? 'Public' : 'Private'}
                                    </button>
                                    {selectedPlan.is_public && (
                                        <a
                                            href={`/share/${selectedPlan.id}`}
                                            target="_blank"
                                            className="p-2.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                                        >
                                            <ExternalLink className="w-4 h-4" />
                                        </a>
                                    )}
                                </div>
                            </div>

                            <div className="grid gap-6">
                                {(Array.isArray(selectedPlan.content) ? selectedPlan.content : []).map((idea: any, i: number) => (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: i * 0.1 }}
                                        key={i}
                                        className="glass-card p-6 rounded-3xl"
                                    >
                                        <div className="flex items-start gap-4">
                                            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 text-primary font-bold">
                                                {i + 1}
                                            </div>
                                            <div className="space-y-4">
                                                <h3 className="text-xl font-bold">{idea.Title || idea.title}</h3>
                                                <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl italic text-primary/80">
                                                    {idea.Hook || idea.hook}
                                                </div>
                                                <p className="text-muted-foreground leading-relaxed">
                                                    {idea.Description || idea.description}
                                                </p>
                                            </div>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                        </motion.div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center p-8">
                            <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-6">
                                <PenTool className="w-10 h-10" />
                            </div>
                            <h2 className="text-2xl font-bold mb-2">Ready to plan?</h2>
                            <p className="text-muted-foreground max-w-sm">
                                Enter a topic in the sidebar and let AI generate a strategic content plan for you.
                            </p>
                        </div>
                    )}
                </AnimatePresence>
            </main>
        </div>
    );
}
