import { useEffect, useRef } from 'react';
import { initCapacitorBridge } from '../utils/capacitorBridge';

interface BackNavigationState {
  showSplash: boolean;
  activeTab: string;
  isProfileOpen: boolean;
  isPhoneAuthOpen: boolean;
  isSubscriptionOpen: boolean;
  isReviewPrivacyOpen: boolean;
  isParentalConsentOpen: boolean;
  hasCelebration: boolean;
  onDismissCelebration: () => void;
  onCloseProfile: () => void;
  onClosePhoneAuth: () => void;
  onCloseSubscription: () => void;
  onCloseReviewPrivacy: () => void;
  onNavigateHome: () => void;
}

export function useAndroidBackNavigation(state: BackNavigationState) {
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    return initCapacitorBridge({
      handleBackPress: () => {
        const s = stateRef.current;
        if (s.hasCelebration) {
          s.onDismissCelebration();
          return true;
        }
        if (s.isProfileOpen) {
          s.onCloseProfile();
          return true;
        }
        if (s.isPhoneAuthOpen) {
          s.onClosePhoneAuth();
          return true;
        }
        if (s.isSubscriptionOpen) {
          s.onCloseSubscription();
          return true;
        }
        if (s.isReviewPrivacyOpen) {
          s.onCloseReviewPrivacy();
          return true;
        }
        if (s.isParentalConsentOpen) {
          return true;
        }
        if (!s.showSplash && s.activeTab !== 'tutor') {
          s.onNavigateHome();
          return true;
        }
        return false;
      },
    });
  }, []);
}
