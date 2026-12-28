import { LegalPageBody } from "@/components/native/LegalPage";

export default function CookiesPage(props: Parameters<typeof LegalPageBody>[0]) {
  return <LegalPageBody {...props} />;
}
