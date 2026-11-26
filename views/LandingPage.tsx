import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Hero, { TrustStrip } from '../components/marketing/Hero';
import GoalPicker from '../components/marketing/GoalPicker';
import ProductTour from '../components/marketing/ProductTour';
import Highlights from '../components/marketing/Highlights';
import AppShowcase from '../components/marketing/AppShowcase';
import { AudienceSection, ClosingCTA, FAQSection } from '../components/marketing/Sections';
import { scrollToSection } from '../lib/site';

const LandingPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const target = (location.state as { scrollTo?: string } | null)?.scrollTo;
    if (!target) return;
    const t = window.setTimeout(() => {
      scrollToSection(target);
      navigate('.', { replace: true, state: null });
    }, 60);
    return () => window.clearTimeout(t);
  }, [location.state, navigate]);

  return (
    <>
      <Hero />
      <TrustStrip />
      <GoalPicker />
      <ProductTour />
      <Highlights />
      <AppShowcase />
      <AudienceSection />
      <FAQSection />
      <ClosingCTA />
    </>
  );
};

export default LandingPage;
