"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Layout, Megaphone, Check, Globe } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiGet } from "@/lib/api-client";
import { slugify } from "@/lib/slug";
import { useLandingPageStore } from "@/lib/store";
import type { LandingPage, LandingPageTemplate } from "@/lib/types";
import { templateRenderers } from "@/app/p/[slug]/templates";

const steps = [
  { label: "Template", icon: Layout },
  { label: "Content", icon: Megaphone },
  { label: "Review", icon: Check },
];

const templates = [
  { id: "tpl-hero", name: "Hero-Focused", description: "Bold headline with a single strong CTA. Best for clear value propositions.", preview: "gradient-to-r from-blue to-indigo", bestFor: "Clear value propositions" },
  { id: "tpl-problem", name: "Problem-Aware", description: "Headline and CTA laid out for problem-focused messaging.", preview: "gradient-to-r from-amber to-orange", bestFor: "Problem-focused concepts" },
  { id: "tpl-social", name: "Trust-Focused", description: "Centered headline and CTA layout with a calm, trust-oriented presentation.", preview: "gradient-to-r from-green to-emerald", bestFor: "Considered purchases" },
  { id: "tpl-pricing", name: "Pricing-First", description: "Price-framed layout for willingness-to-pay tests.", preview: "gradient-to-r from-purple to-violet", bestFor: "Pricing experiments" },
  { id: "tpl-minimal", name: "Minimal", description: "Clean, distraction-free. Lets the headline do all the work.", preview: "gradient-to-r from-slate to-gray", bestFor: "Early validation" },
  { id: "tpl-custom", name: "Custom HTML", description: "Upload your own self-contained index.html (HTML + CSS). CTA buttons marked data-pod-cta open the PoD intent modal.", preview: "gradient-to-r from-slate-700 to-slate-900", bestFor: "Bespoke designs that don't fit a template" },
];

const positioningOptions = [
  { id: "pos-timesaving", label: "Time Savings", desc: "Emphasize time saved" },
  { id: "pos-automation", label: "Automation", desc: "Emphasize automation" },
  { id: "pos-speed", label: "Speed", desc: "Emphasize speed" },
  { id: "pos-accuracy", label: "Accuracy", desc: "Emphasize accuracy" },
];

const ctaOptions = [
  "Join Waitlist", "Get Early Access", "Request Early Access", "Book a Call", "See How It Works", "Learn More",
];

interface ProjectOption {
  id: string;
  name: string;
  experiments?: Array<{ id: string; name: string }>;
}

export default function NewLandingPagePage() {
  const router = useRouter();
  const { addLandingPage } = useLandingPageStore();
  const [step, setStep] = useState(0);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedExperimentId, setSelectedExperimentId] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("tpl-hero");
  const [headline, setHeadline] = useState("");
  const [subheadline, setSubheadline] = useState("");
  const [selectedCta, setSelectedCta] = useState("Join Waitlist");
  const [selectedPositioning, setSelectedPositioning] = useState("pos-timesaving");
  const [pageName, setPageName] = useState("");
  const [surveyEnabled, setSurveyEnabled] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const requestedProjectId = params?.get("projectId") || "";
    const requestedExperimentId = params?.get("experimentId") || "";

    apiGet<{ data?: ProjectOption[] }>("/api/projects")
      .then((body) => {
        if (cancelled) return;
        const list = Array.isArray(body.data) ? body.data : [];
        setProjects(list);
        const initialProject = list.find((p) => p.id === requestedProjectId) || list[0];
        if (initialProject) {
          setSelectedProjectId(initialProject.id);
          const experiments = initialProject.experiments || [];
          const initialExperiment = experiments.find((e) => e.id === requestedExperimentId);
          setSelectedExperimentId(initialExperiment?.id || "");
        }
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message || "Failed to load projects");
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );
  const experiments = selectedProject?.experiments || [];

  const templateMap: Record<string, LandingPageTemplate> = {
    "tpl-hero": "hero",
    "tpl-problem": "problem",
    "tpl-social": "social-proof",
    "tpl-pricing": "pricing",
    "tpl-minimal": "minimal",
    "tpl-custom": "custom",
  };

  const positioningMap: Record<string, string> = {
    "pos-timesaving": "Time Savings",
    "pos-automation": "Automation",
    "pos-speed": "Speed",
    "pos-accuracy": "Accuracy",
  };

  const selectedTpl = templates.find((t) => t.id === selectedTemplate);
  const previewTemplate = templateMap[selectedTemplate] || "hero";
  const positioningLabel = positioningMap[selectedPositioning] || selectedPositioning;

  const handleProjectChange = (projectId: string) => {
    setSelectedProjectId(projectId);
    const project = projects.find((p) => p.id === projectId);
    const firstExperiment = project?.experiments?.[0];
    setSelectedExperimentId(firstExperiment?.id || "");
  };

  const handlePublish = async () => {
    setError("");
    if (!selectedProjectId) {
      setError("Select a project for this page.");
      return;
    }
    if (!headline.trim() || !subheadline.trim()) {
      setError("Headline and subheadline are required.");
      return;
    }

    setPublishing(true);
    const template = templateMap[selectedTemplate] || "hero";
    const slug = slugify(pageName.trim() || headline.trim()) || `smoke-page-${Date.now().toString(36).slice(-4)}`;
    const name = pageName.trim() || headline.trim().slice(0, 40);

    try {
      await addLandingPage({
        projectId: selectedProjectId,
        experimentId: selectedExperimentId || undefined,
        name,
        template,
        headline: headline.trim(),
        subheadline: subheadline.trim(),
        cta: selectedCta,
        positioning: positioningLabel,
        status: "live",
        slug,
        surveyEnabled,
        visitors: 0,
        conversions: 0,
        conversionRate: 0,
      });

      if (template === "custom") {
        const newest = useLandingPageStore.getState().landingPages[0];
        if (newest?.id) {
          router.push(`/dashboard/landing-pages/${newest.id}`);
          return;
        }
      }
      router.push("/dashboard/experiments?view=pages");
    } catch (e) {
      setError((e as Error).message || "Failed to create landing page");
    } finally {
      setPublishing(false);
    }
  };

  const previewPage: LandingPage = {
    id: "preview",
    projectId: selectedProjectId || "preview",
    experimentId: selectedExperimentId || undefined,
    name: pageName || headline.slice(0, 40) || "Preview",
    template: previewTemplate,
    headline: headline || "Your headline here",
    subheadline: subheadline || "Your subheadline will appear here.",
    cta: selectedCta,
    positioning: positioningLabel,
    status: "draft",
    slug: slugify(pageName || headline) || "preview",
    surveyEnabled,
    visitors: 0,
    conversions: 0,
    conversionRate: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link href="/dashboard/experiments?view=pages"><Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold">Add Landing Page</h1>
          <p className="text-sm text-text-secondary">Create a smoke-test landing page under an existing project.</p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red/10 border border-red/30 text-red text-sm flex items-center justify-between gap-3">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError("")}>Dismiss</Button>
        </div>
      )}

      {projectsLoading ? (
        <Card><CardContent className="p-8 text-center text-sm text-text-tertiary">Loading projects...</CardContent></Card>
      ) : projects.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-text-primary">No projects yet</p>
            <p className="text-xs text-text-secondary">Create a project and smoke test first — this page attaches to an existing project.</p>
            <Link href="/dashboard/experiments/new" className="inline-block text-xs font-medium text-blue hover:underline">
              Create a smoke test →
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Step Indicator */}
          <div className="flex items-center gap-2">
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <React.Fragment key={s.label}>
                  <button onClick={() => setStep(i)} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${i === step ? "bg-blue/10 text-blue border border-blue/30" : i < step ? "text-green" : "text-text-tertiary"}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${i < step ? "bg-green text-white" : i === step ? "bg-blue text-white" : "bg-surface-elevated"}`}>
                      {i < step ? <Check className="w-3 h-3" /> : i + 1}
                    </div>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {i < steps.length - 1 && <div className={`flex-1 h-px ${i < step ? "bg-green" : "bg-border"}`} />}
                </React.Fragment>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div key="step-0" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Choose a Template</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {templates.map((tpl) => (
                      <button key={tpl.id} onClick={() => setSelectedTemplate(tpl.id)}
                        className={`w-full text-left p-4 rounded-lg border transition-all ${selectedTemplate === tpl.id ? "border-blue bg-blue/5" : "border-border hover:border-border/80"}`}>
                        <div className="flex items-center gap-4">
                          <div className={`w-16 h-16 rounded-lg bg-${tpl.preview} flex items-center justify-center shrink-0`}>
                            <Layout className="w-6 h-6 text-white" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="text-sm font-semibold">{tpl.name}</h3>
                              {selectedTemplate === tpl.id && <Badge variant="blue">Selected</Badge>}
                            </div>
                            <p className="text-xs text-text-secondary">{tpl.description}</p>
                            <p className="text-[10px] text-text-tertiary mt-1">Best for: {tpl.bestFor}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div key="step-1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="grid lg:grid-cols-2 gap-4">
                <Card>
                  <CardHeader><CardTitle>Page Content</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="landing-project" className="block text-xs font-medium text-text-secondary mb-1">Project</label>
                        <select
                          id="landing-project"
                          value={selectedProjectId}
                          onChange={(e) => handleProjectChange(e.target.value)}
                          className="w-full h-9 rounded-md border border-border bg-surface-elevated px-3 text-sm text-text-primary"
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="landing-experiment" className="block text-xs font-medium text-text-secondary mb-1">Experiment (optional)</label>
                        <select
                          id="landing-experiment"
                          value={selectedExperimentId}
                          onChange={(e) => setSelectedExperimentId(e.target.value)}
                          className="w-full h-9 rounded-md border border-border bg-surface-elevated px-3 text-sm text-text-primary"
                        >
                          <option value="">No experiment (project-level)</option>
                          {experiments.map((exp) => (
                            <option key={exp.id} value={exp.id}>{exp.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <Input label="Page Name" value={pageName} onChange={(e) => setPageName(e.target.value)} placeholder="e.g., Time-Savings Hero Page" />
                    <Input label="Headline" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Your main value proposition" />
                    <Textarea label="Subheadline" value={subheadline} onChange={(e) => setSubheadline(e.target.value)} placeholder="Supporting text below the headline" />

                    <div>
                      <label className="block text-sm font-medium text-text-secondary mb-2">Positioning Angle</label>
                      <div className="grid grid-cols-2 gap-2">
                        {positioningOptions.map((pos) => (
                          <button key={pos.id} onClick={() => setSelectedPositioning(pos.id)}
                            className={`text-left p-3 rounded-lg border transition-all ${selectedPositioning === pos.id ? "border-blue bg-blue/5" : "border-border hover:border-border/80"}`}>
                            <p className="text-sm font-medium">{pos.label}</p>
                            <p className="text-xs text-text-tertiary">{pos.desc}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-text-secondary mb-2">Call to Action</label>
                      <div className="flex flex-wrap gap-2">
                        {ctaOptions.map((cta) => (
                          <button key={cta} onClick={() => setSelectedCta(cta)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${selectedCta === cta ? "border-blue bg-blue/10 text-blue" : "border-border text-text-tertiary hover:text-text-secondary"}`}>
                            {cta}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-border">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-text-primary">High-Intent Micro-Survey</p>
                          <p className="text-xs text-text-tertiary">3-step modal capturing core bottleneck & price elasticity upon CTA click</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSurveyEnabled(!surveyEnabled)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            surveyEnabled ? "bg-blue" : "bg-surface-elevated border border-border"
                          }`}
                          aria-label="Toggle micro-survey"
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              surveyEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="overflow-hidden">
                  <CardHeader className="py-3"><div className="flex items-center gap-2"><Globe className="w-4 h-4 text-text-tertiary" /><span className="text-xs font-medium text-text-tertiary">Live Preview — {selectedTpl?.name}</span></div></CardHeader>
                  <div className="border-t border-border max-h-[480px] overflow-auto">
                    {previewTemplate === "custom" ? (
                      <div className="flex h-[440px] flex-col items-center justify-center gap-2 px-8 text-center">
                        <Layout className="w-8 h-8 text-text-tertiary" />
                        <p className="text-sm font-medium">Custom HTML page</p>
                        <p className="text-xs text-text-secondary">
                          After creating the page you&apos;ll be taken to its editor to upload your
                          self-contained index.html.
                        </p>
                      </div>
                    ) : (
                      <div className="scale-[0.55] origin-top-left w-[182%] h-[420px] overflow-hidden">
                        {(() => {
                          const Preview = templateRenderers[previewTemplate] || templateRenderers.hero;
                          return <Preview page={previewPage} />;
                        })()}
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div key="step-2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Review & Create</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-surface-elevated rounded-lg p-3"><p className="text-[10px] text-text-tertiary mb-1">Project</p><p className="text-sm font-medium">{selectedProject?.name}</p></div>
                      <div className="bg-surface-elevated rounded-lg p-3"><p className="text-[10px] text-text-tertiary mb-1">Experiment</p><p className="text-sm font-medium">{experiments.find((e) => e.id === selectedExperimentId)?.name || "—"}</p></div>
                      <div className="bg-surface-elevated rounded-lg p-3"><p className="text-[10px] text-text-tertiary mb-1">Template</p><p className="text-sm font-medium">{selectedTpl?.name}</p></div>
                      <div className="bg-surface-elevated rounded-lg p-3"><p className="text-[10px] text-text-tertiary mb-1">CTA</p><p className="text-sm font-medium">{selectedCta}</p></div>
                    </div>
                    <div className="rounded-lg border border-border p-4 text-xs text-text-secondary space-y-1">
                      <p className="text-sm font-semibold text-text-primary">{headline || "No headline yet"}</p>
                      <p>{subheadline || "No subheadline yet"}</p>
                    </div>
                    <div className="flex gap-3">
                      <Button className="flex-1" onClick={handlePublish} disabled={publishing}>
                        {publishing ? "Creating..." : previewTemplate === "custom" ? "Create Page & Upload HTML" : "Publish Page"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <Button variant="secondary" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
              <ArrowLeft className="w-4 h-4 mr-1" />Back
            </Button>
            {step < 2 && (
              <Button
                onClick={() => {
                  if (step === 1 && (!headline.trim() || !subheadline.trim())) {
                    setError("Headline and subheadline are required.");
                    return;
                  }
                  setError("");
                  setStep(step + 1);
                }}
              >
                Next<ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
