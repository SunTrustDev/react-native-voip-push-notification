import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * Native module specification for VoIP Push Notification
 * This spec is used by Codegen to generate type-safe bindings
 */
export interface Spec extends TurboModule {
  /**
   * Register for VoIP push token
   */
  registerVoipToken(): void;

  /**
   * Called when VoIP notification processing is complete
   * @param uuid - The unique identifier for the notification
   */
  onVoipNotificationCompleted(uuid: string): void;

  /**
   * Required for EventEmitter - add listener
   */
  addListener(eventName: string): void;

  /**
   * Required for EventEmitter - remove listeners
   */
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>(
  'RNVoipPushNotificationManager'
);
