import { LandingLayout } from '../../components/layout/LandingLayout'
import { CapabilitiesSection } from '../../components/landing/CapabilitiesSection'
import { FeaturesSection } from '../../components/landing/FeaturesSection'
import { FinalCTASection } from '../../components/landing/FinalCTASection'
import { FooterSection } from '../../components/landing/FooterSection'
import { HeroSection } from '../../components/landing/HeroSection'
import { HowItWorksSection } from '../../components/landing/HowItWorksSection'

export function LandingPage() {
  return (
    <LandingLayout>
      <HeroSection />
      <FeaturesSection />
      <HowItWorksSection />
      <CapabilitiesSection />
      <FinalCTASection />
      <FooterSection />
    </LandingLayout>
  )
}
