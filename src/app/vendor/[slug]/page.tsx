import { VendorProfileView } from "@/components/VendorProfileView";

type Props = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function VendorPage({ params }: Props) {
  const { slug } = await params;

  return <VendorProfileView vendorSlug={slug} />;
}
