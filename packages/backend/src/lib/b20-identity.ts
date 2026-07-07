import { one } from '../db';
import { getB20Launch, type B20LaunchRow } from './b20-launch-store';
import { getXUserByAccountId } from './x-user-store';

export type MorvAddressProfile = {
  address: string;
  label: string;
  twitterUsername: string | null;
  avatarUrl: string | null;
  morvLinked: boolean;
};

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function twitterAvatar(username: string): string {
  return `https://unavatar.io/twitter/${encodeURIComponent(username.replace(/^@/, ''))}`;
}

async function profileFromAccountWallet(address: string): Promise<MorvAddressProfile | null> {
  const row = await one<{ id: string }>(
    'SELECT id FROM accounts WHERE lower(wallet_address) = $1 LIMIT 1',
    [address.toLowerCase()]
  );
  if (!row) return null;

  const x = await getXUserByAccountId(row.id);
  if (!x?.twitter_username) return null;

  return {
    address,
    label: `@${x.twitter_username}`,
    twitterUsername: x.twitter_username,
    avatarUrl: twitterAvatar(x.twitter_username),
    morvLinked: true,
  };
}

function profileFromLaunchRow(
  address: string,
  launch: B20LaunchRow,
  role: 'launcher' | 'fee'
): MorvAddressProfile | null {
  const lower = address.toLowerCase();
  const isLauncher = launch.launcher_address.toLowerCase() === lower;
  const isFee =
    launch.fee_recipient?.toLowerCase() === lower || launch.token_admin?.toLowerCase() === lower;

  if (role === 'launcher' && isLauncher) {
    if (launch.launcher_twitter_username) {
      return {
        address,
        label: `@${launch.launcher_twitter_username}`,
        twitterUsername: launch.launcher_twitter_username,
        avatarUrl: launch.launcher_twitter_avatar ?? twitterAvatar(launch.launcher_twitter_username),
        morvLinked: Boolean(launch.account_id || launch.token_context?.includes('morv')),
      };
    }
  }

  if (role === 'fee' && isFee) {
    if (launch.fee_twitter_username) {
      return {
        address,
        label: `@${launch.fee_twitter_username}`,
        twitterUsername: launch.fee_twitter_username,
        avatarUrl: launch.fee_twitter_avatar ?? twitterAvatar(launch.fee_twitter_username),
        morvLinked: Boolean(launch.account_id || launch.token_context?.includes('morv')),
      };
    }
    if (launch.launcher_twitter_username && launch.token_admin?.toLowerCase() === lower) {
      return {
        address,
        label: `@${launch.launcher_twitter_username}`,
        twitterUsername: launch.launcher_twitter_username,
        avatarUrl: launch.launcher_twitter_avatar ?? twitterAvatar(launch.launcher_twitter_username),
        morvLinked: true,
      };
    }
  }

  return null;
}

export async function resolveAddressProfile(
  address: string,
  launch?: B20LaunchRow | null,
  role: 'launcher' | 'fee' = 'launcher'
): Promise<MorvAddressProfile> {
  const normalized = address.toLowerCase();

  const row = launch ?? (await getB20Launch(normalized));
  if (row) {
    const fromLaunch = profileFromLaunchRow(normalized, row, role);
    if (fromLaunch) return fromLaunch;
  }

  const fromAccount = await profileFromAccountWallet(normalized);
  if (fromAccount) return fromAccount;

  return {
    address: normalized,
    label: shortAddress(normalized),
    twitterUsername: null,
    avatarUrl: null,
    morvLinked: false,
  };
}
