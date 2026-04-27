//
//  RNVoipPushNotificationManager.h
//  RNVoipPushNotification
//
//  Copyright 2016-2024 The react-native-voip-push-notification Contributors
//  see: https://github.com/react-native-webrtc/react-native-voip-push-notification/graphs/contributors
//  SPDX-License-Identifier: ISC, MIT
//

#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <PushKit/PushKit.h>

#ifdef RCT_NEW_ARCH_ENABLED
#import <RNVoipPushNotificationSpec/RNVoipPushNotificationSpec.h>
@interface RNVoipPushNotificationManager : NativeRNVoipPushNotificationSpecBase <NativeRNVoipPushNotificationSpec>
#else
@interface RNVoipPushNotificationManager : RCTEventEmitter <RCTBridgeModule>
#endif

typedef void (^RNVoipPushNotificationCompletion)(void);

@property (nonatomic, strong) NSMutableDictionary<NSString *, RNVoipPushNotificationCompletion> *completionHandlers;

+ (void)voipRegistration;
+ (void)didUpdatePushCredentials:(PKPushCredentials *)credentials forType:(NSString *)type NS_SWIFT_NAME(didUpdatePushCredentials(_:forType:));
+ (void)didReceiveIncomingPushWithPayload:(PKPushPayload *)payload forType:(NSString *)type NS_SWIFT_NAME(didReceiveIncomingPush(with:forType:));
+ (void)addCompletionHandler:(NSString *)uuid completionHandler:(RNVoipPushNotificationCompletion)completionHandler NS_SWIFT_NAME(addCompletionHandler(_:completionHandler:));
+ (void)removeCompletionHandler:(NSString *)uuid;

@end
