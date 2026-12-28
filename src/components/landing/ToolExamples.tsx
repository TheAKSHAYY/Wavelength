import { useEffect } from "react";
import ThumbnailStudio from "./ThumbnailStudio";
import ShortsStudio from "./ShortsStudio";

export default function ToolExamples() {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#shorts-studio" || hash === "#thumbnail-studio") {
      document.getElementById(hash.slice(1))?.scrollIntoView({block:"start"});
    }
  }, []);
  return <><ThumbnailStudio /><ShortsStudio /></>;
}
