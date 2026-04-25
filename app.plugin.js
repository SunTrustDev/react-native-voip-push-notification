const {
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
} = require('@expo/config-plugins');

/**
 * Expo Config Plugin for react-native-voip-push-notification
 * Automatically configures iOS for VoIP Push Notifications (PushKit)
 * 
 * @param {Object} config - Expo config object
 * @param {Object} props - Plugin properties
 * @param {string} props.mode - 'development' or 'production' (default: 'development')
 */
const withVoipPushNotification = (config, props = {}) => {
  const mode = props.mode === 'production' ? 'production' : 'development';

  // Add VoIP background mode to Info.plist
  config = withInfoPlist(config, (config) => {
    const backgroundModes = config.modResults.UIBackgroundModes || [];
    
    if (!backgroundModes.includes('voip')) {
      backgroundModes.push('voip');
    }
    
    config.modResults.UIBackgroundModes = backgroundModes;
    return config;
  });

  // Add Push Notifications entitlement
  config = withEntitlementsPlist(config, (config) => {
    config.modResults['aps-environment'] = mode;
    return config;
  });

  // Add Push Notifications capability to Xcode project
  config = withXcodeProject(config, (config) => {
    const xcodeProject = config.modResults;
    const targetUuid = xcodeProject.getFirstTarget()?.uuid;
    
    if (targetUuid) {
      xcodeProject.addTargetAttribute(
        'SystemCapabilities',
        {
          'com.apple.Push': { enabled: 1 },
          'com.apple.BackgroundModes': { enabled: 1 },
        },
        targetUuid
      );
    }

    return config;
  });

  return config;
};

module.exports = withVoipPushNotification;
