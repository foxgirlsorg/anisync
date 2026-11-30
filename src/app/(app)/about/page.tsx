import AboutContent from "@/components/AboutContent";
import pkg from "../../../../package.json";

export default function AboutPage() {
  return <AboutContent version={pkg.version} />;
}
