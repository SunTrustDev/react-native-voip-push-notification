const {
  withEntitlementsPlist,
  withAppDelegate,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const BRIDGING_HEADER_IMPORT = '#import <RNVoipPushNotification/RNVoipPushNotificationManager.h>';
const SWIFT_PUSHKIT_IMPORT = 'import PushKit';
const SWIFT_APP_DELEGATE_EXTENSION_MARKER = 'extension AppDelegate: PKPushRegistryDelegate';
const SWIFT_APP_DELEGATE_EXTENSION = `

extension AppDelegate: PKPushRegistryDelegate {
  func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
    RNVoipPushNotificationManager.didUpdatePushCredentials(pushCredentials, forType: type.rawValue)
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    // PushKit requires this delegate method, but the JS API has no invalidation event.
  }

  func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
    if let uuid = payload.dictionaryPayload["uuid"] as? String {
      RNVoipPushNotificationManager.addCompletionHandler(uuid, completionHandler: completion)
    } else {
      completion()
    }

    RNVoipPushNotificationManager.didReceiveIncomingPush(with: payload, forType: type.rawValue)
  }
}
`;

function walkForBridgingHeader(directory) {
  if (!fs.existsSync(directory)) {
    return null;
  }

  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'Pods' || entry.name === 'build' || entry.name.endsWith('.xcodeproj')) {
      continue;
    }

    const entryPath = path.join(directory, entry.name);
    if (entry.isFile() && entry.name.endsWith('-Bridging-Header.h')) {
      return entryPath;
    }

    if (entry.isDirectory()) {
      const result = walkForBridgingHeader(entryPath);
      if (result) {
        return result;
      }
    }
  }

  return null;
}

function getBridgingHeaderPath({ platformProjectRoot, projectName }) {
  const existingHeaderPath = walkForBridgingHeader(platformProjectRoot);
  if (existingHeaderPath) {
    return existingHeaderPath;
  }

  const resolvedProjectName = projectName || path.basename(platformProjectRoot);
  const appDirectory = path.join(platformProjectRoot, resolvedProjectName);
  fs.mkdirSync(appDirectory, { recursive: true });
  return path.join(appDirectory, `${resolvedProjectName}-Bridging-Header.h`);
}

function addSwiftImport(contents, importLine) {
  if (contents.includes(importLine)) {
    return contents;
  }

  const lines = contents.split('\n');
  const lastImportIndex = lines.reduce((lastIndex, line, index) => {
    return line.startsWith('import ') ? index : lastIndex;
  }, -1);

  if (lastImportIndex >= 0) {
    lines.splice(lastImportIndex + 1, 0, importLine);
    return lines.join('\n');
  }

  return `${importLine}\n${contents}`;
}

const withVoipPushNotificationAppDelegate = (config) => {
  return withAppDelegate(config, (config) => {
    if (config.modResults.language !== 'swift') {
      return config;
    }

    let contents = addSwiftImport(config.modResults.contents, SWIFT_PUSHKIT_IMPORT);
    if (!contents.includes(SWIFT_APP_DELEGATE_EXTENSION_MARKER)) {
      contents = `${contents.trimEnd()}${SWIFT_APP_DELEGATE_EXTENSION}\n`;
    }

    config.modResults.contents = contents;
    return config;
  });
};

const withVoipPushNotificationBridgingHeader = (config) => {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const { platformProjectRoot, projectName } = config.modRequest;
      const bridgingHeaderPath = getBridgingHeaderPath({
        platformProjectRoot,
        projectName,
      });

      const contents = fs.existsSync(bridgingHeaderPath)
        ? fs.readFileSync(bridgingHeaderPath, 'utf8')
        : '';

      if (!contents.includes(BRIDGING_HEADER_IMPORT)) {
        const nextContents = `${contents.trimEnd()}\n${BRIDGING_HEADER_IMPORT}\n`;
        fs.writeFileSync(bridgingHeaderPath, nextContents);
      }

      return config;
    },
  ]);
};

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

  config = withVoipPushNotificationAppDelegate(config);
  config = withVoipPushNotificationBridgingHeader(config);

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
