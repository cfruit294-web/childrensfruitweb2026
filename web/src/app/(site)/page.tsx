import type { Metadata } from "next";
import { JsonLd } from "@/components/blog/breadcrumb";
import { NewsletterSection } from "@/components/blog/newsletter";
import { AboutSection } from "@/components/home/about-section";
import { CallToAction } from "@/components/home/call-to-action";
import { CommunityStories } from "@/components/home/community-stories";
import { EventsSection } from "@/components/home/events-section";
import { HeroSection } from "@/components/home/hero-section";
import { ImpactStatistics } from "@/components/home/impact-statistics";
import { LatestBlogPosts } from "@/components/home/latest-blog-posts";
import { MissionPillars } from "@/components/home/mission-pillars";
import { ProgramsSection } from "@/components/home/programs-section";
import { ServicesSection } from "@/components/home/services-section";
import { TeamSection } from "@/components/home/team-section";
import { VideoShowcase } from "@/components/home/video-showcase";
import { FACEBOOK_URL, PHONE, SITE_NAME, SITE_URL, TIKTOK_URL, YOUTUBE_URL } from "@/lib/site";

export const revalidate = 600;

const title = "Children's Fruit : éducation chrétienne, films et mentorat à Abidjan";
const description = "Organisation chrétienne à but non lucratif d'Abidjan : enseignements bibliques, films et séries, vacances bibliques, mentorat des jeunes et concerts.";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: SITE_NAME, locale: "fr_FR", type: "website", images: [{ url: "/accueil/partage.jpg", width: 1200, height: 630, alt: "Des jeunes de Children's Fruit réunis devant la croix" }] },
  twitter: { card: "summary_large_image" },
};

const DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "NGO", "@id": `${SITE_URL}/#organisation`, name: SITE_NAME, url: SITE_URL, description,
      logo: `${SITE_URL}/logo.webp`, image: `${SITE_URL}/accueil/partage.jpg`, slogan: "Porte ta croix et suis-moi", telephone: PHONE,
      address: { "@type": "PostalAddress", streetAddress: "Riviera", addressLocality: "Abidjan", addressCountry: "CI" },
      sameAs: [YOUTUBE_URL, FACEBOOK_URL, TIKTOK_URL],
    },
    {
      "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE_NAME, url: SITE_URL, inLanguage: "fr", publisher: { "@id": `${SITE_URL}/#organisation` },
      potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/webtv/videos?q={search_term_string}`, "query-input": "required name=search_term_string" },
    },
  ],
};

export default function Home() {
  return (
    <>
      <JsonLd data={DATA} />
      <HeroSection />
      <MissionPillars hideTitle />
      <AboutSection />
      <ProgramsSection />
      <ImpactStatistics />
      <ServicesSection />
      <VideoShowcase />
      <CallToAction />
      <TeamSection />
      <EventsSection />
      <CommunityStories />
      <LatestBlogPosts />
      <NewsletterSection />
    </>
  );
}
