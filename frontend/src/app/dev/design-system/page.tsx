import { notFound } from "next/navigation";
import { DesignSystemPreviewClient } from "@/components/dev/DesignSystemPreviewClient";

export default function DesignSystemPreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DesignSystemPreviewClient />;
}
