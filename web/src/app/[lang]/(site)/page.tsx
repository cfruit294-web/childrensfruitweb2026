import { languages, ogLocale } from "@/lib/seo";
import { speak, to, type Lang } from "@/lib/lang";
import { getLang } from "@/lib/lang-server";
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
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { about, ORG, organization } from "@/lib/structured";

export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang(), say = speak(lang), description = about(lang), title = say("Children's Fruit : éducation chrétienne, films et mentorat à Abidjan", "Children's Fruit: Christian education, films and mentoring in Abidjan");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: to(lang, "/"), languages: languages("/") },
    openGraph: { title, description, url: to(lang, "/"), siteName: SITE_NAME, locale: ogLocale(lang), type: "website", images: [{ url: "/accueil/partage.jpg", width: 1200, height: 630, alt: say("Des jeunes de Children's Fruit réunis devant la croix", "Young people from Children's Fruit gathered in front of the cross") }] },
    twitter: { card: "summary_large_image" },
  };
}

const data = (lang: Lang) => ({
  "@context": "https://schema.org",
  "@graph": [
    organization(lang),
    {
      "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE_NAME, url: SITE_URL, inLanguage: ["fr", "en"], publisher: ORG,
      potentialAction: { "@type": "SearchAction", target: `${SITE_URL}${to(lang, "/webtv/videos")}?q={search_term_string}`, "query-input": "required name=search_term_string" },
    },
  ],
});

export default async function Home() {
  return (
    <>
      <JsonLd data={data(await getLang())} />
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
