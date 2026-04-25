import type { TurboModule, CodegenTypes } from 'react-native';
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
   * TurboModule event emitter for register event.
   */
  readonly onRemoteNotificationsRegistered: CodegenTypes.EventEmitter<string>;

  /**
   * TurboModule event emitter for notification event.
   */
  readonly onRemoteNotificationReceived: CodegenTypes.EventEmitter<CodegenTypes.UnsafeObject>;

  /**
   * TurboModule event emitter for delayed startup events.
   */
  readonly onDidLoadWithEvents: CodegenTypes.EventEmitter<ReadonlyArray<CodegenTypes.UnsafeObject>>;

  /**
   * Required for compatibility with NativeEventEmitter fallback.
   */
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>(
  'RNVoipPushNotificationManager'
);
