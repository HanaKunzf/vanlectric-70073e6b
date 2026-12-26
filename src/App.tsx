import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "./pages/Home.tsx";
import { CookieBanner } from "@/components/ui/CookieBanner";

// Home is part of the main bundle; every other page loads on demand.
const Wizard = lazy(() => import("./pages/Wizard.tsx"));
const Results = lazy(() => import("./pages/Results.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const HowItWorks = lazy(() => import("./pages/HowItWorks.tsx"));
const Guides = lazy(() => import("./pages/Guides.tsx"));
const GuideArticle = lazy(() => import("./pages/GuideArticle.tsx"));
const Guide = lazy(() => import("./pages/Guide.tsx"));
const Checklist = lazy(() => import("./pages/Checklist.tsx"));
const Examples = lazy(() => import("./pages/Examples.tsx"));
const About = lazy(() => import("./pages/About.tsx"));
const Disclaimer = lazy(() => import("./pages/Disclaimer.tsx"));
const Contact = lazy(() => import("./pages/Contact.tsx"));
const CalculationLogic = lazy(() => import("./pages/CalculationLogic.tsx"));

const PageFallback = () => <div className="min-h-screen bg-background" aria-busy="true" />;

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/planner" element={<Wizard />} />
            <Route path="/wizard" element={<Wizard />} />
            <Route path="/results" element={<Results />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/electrical-guide" element={<Guide />} />
            <Route path="/resources" element={<Guides />} />
            <Route path="/resources/:slug" element={<GuideArticle />} />
            {/* Legacy redirects */}
            <Route path="/guide" element={<Navigate to="/electrical-guide" replace />} />
            <Route path="/guides" element={<Navigate to="/resources" replace />} />
            <Route path="/guides/:slug" element={<GuideArticle />} />
            <Route path="/checklist" element={<Checklist />} />
            <Route path="/examples" element={<Examples />} />
            <Route path="/about" element={<About />} />
            <Route path="/disclaimer" element={<Disclaimer />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/calculation-logic" element={<CalculationLogic />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <CookieBanner />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
