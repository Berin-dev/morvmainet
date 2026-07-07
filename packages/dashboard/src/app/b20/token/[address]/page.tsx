import { B20TokenDetail } from '@/components/b20/B20TokenDetail';

export const metadata = { title: 'B20 Token — Morv' };

type Props = { params: Promise<{ address: string }> };

export default async function B20TokenDetailPage({ params }: Props) {
  const { address } = await params;
  return <B20TokenDetail address={address} />;
}
