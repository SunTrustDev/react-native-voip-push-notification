import {
  ConfigPlugin,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
  IOSConfig,
} from '@expo/config-plugins';

interface VoipPushNotificationPluginProps {
  /**
   * The mode for VoIP push notifications.
   * Use 'development' for testing and 'production' for App Store builds.
   * @default 'development'
   */
  mode?: 'development' | 'production';
}

/**
 * Add VoIP push notification capability to iOS app
 */
const withVoipPushNotificationCapability: ConfigPlugin<VoipPushNotificationPluginProps> = (
  config,
  props = {}
) => {
  // Add VoIP background mode to Info.plist
  config = withInfoPlist(config, (config) => {
    const existingModes = config.modResults.UIBackgroundModes || [];
    
    if (!existingModes.includes('voip')) {
      config.modResults.UIBackgroundModes = [...existingModes, 'voip'];
    }

    return config;
  });

  // Add Push Notifications entitlement
  config = withEntitlementsPlist(config, (config) => {
    const mode = props.mode || 'development';
    config.modResults['aps-environment'] = mode;
    
    return config;
  });

  // Add Push Notifications capability to Xcode project
  config = withXcodeProject(config, async (config) => {
    const xcodeProject = config.modResults;
    
    // Get the target
    const targetUuid = xcodeProject.getFirstTarget()?.uuid;
    
    if (targetUuid) {
      // Add Push Notifications capability
      xcodeProject.addTargetAttribute('SystemCapabilities', {
        'com.apple.Push': { enabled: 1 },
        'com.apple.BackgroundModes': { enabled: 1 },
      }, targetUuid);
    }

    return config;
  });

  return config;
};

/**
 * Expo config plugin for react-native-voip-push-notification
 * 
 * This plugin automatically:
 * - Adds VoIP background mode to Info.plist
 * - Adds Push Notifications entitlement
 * - Configures the required Xcode capabilities
 * 
 * @example
 * ```json
 * {
 *   "expo": {
 *     "plugins": [
 *       ["react-native-voip-push-notification", { "mode": "development" }]
 *     ]
 *   }
 * }
 * ```
 */
const withVoipPushNotification: ConfigPlugin<VoipPushNotificationPluginProps | void> = (
  config,
  props
) => {
  return withVoipPushNotificationCapability(config, props || {});
};

export default withVoipPushNotification;
