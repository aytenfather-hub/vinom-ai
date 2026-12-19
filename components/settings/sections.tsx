'use client';
import type { SettingsSection } from '@/config/nav';
import { ProfileSection } from './profile-section';
import { AccountSection } from './account-section';
import { SecuritySection } from './security-section';
import { BillingSection } from './billing-section';
import { CreditsSection } from './credits-section';
import { DefaultsSection } from './defaults-section';
import { NotificationsSection } from './notifications-section';
import { LanguageSection } from './language-section';
import { AppearanceSection } from './appearance-section';
import { ApiKeysSection } from './api-keys-section';
import { ReferralsSection } from './referrals-section';
import { PrivacySection } from './privacy-section';
import { TeamSection } from './team-section';
import { BrainSection } from './brain-section';

const views: Record<SettingsSection, () => React.ReactNode> = {
  profile: ProfileSection,
  account: AccountSection,
  security: SecuritySection,
  billing: BillingSection,
  credits: CreditsSection,
  defaults: DefaultsSection,
  notifications: NotificationsSection,
  language: LanguageSection,
  appearance: AppearanceSection,
  'api-keys': ApiKeysSection,
  referrals: ReferralsSection,
  privacy: PrivacySection,
  team: TeamSection,
  brain: BrainSection,
};

export function SettingsSectionView({ section }: { section: SettingsSection }) {
  const View = views[section];
  return <View />;
}
