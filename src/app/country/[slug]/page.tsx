import { CountryMarketplaceView } from "@/components/CountryMarketplaceView";

type Props = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function CountryPage({ params }: Props) {
  const { slug } = await params;

  return <CountryMarketplaceView countrySlug={slug} />;
}
