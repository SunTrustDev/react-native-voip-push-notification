//
//  RNVoipPushNotificationManager.mm
//  RNVoipPushNotification
//
//  Copyright 2016-2024 The react-native-voip-push-notification Contributors
//  see: https://github.com/react-native-webrtc/react-native-voip-push-notification/graphs/contributors
//  SPDX-License-Identifier: ISC, MIT
//

#import <PushKit/PushKit.h>
#import "RNVoipPushNotificationManager.h"

#import <React/RCTBridge.h>
#import <React/RCTEventDispatcher.h>
#import <React/RCTLog.h>
#import <React/RCTUtils.h>

NSString *const RNVoipPushRemoteNotificationsRegisteredEvent = @"RNVoipPushRemoteNotificationsRegisteredEvent";
NSString *const RNVoipPushRemoteNotificationReceivedEvent = @"RNVoipPushRemoteNotificationReceivedEvent";
NSString *const RNVoipPushDidLoadWithEvents = @"RNVoipPushDidLoadWithEvents";

@implementation RNVoipPushNotificationManager
{
    bool _hasListeners;
    NSMutableArray *_delayedEvents;
}

RCT_EXPORT_MODULE();

static bool _isVoipRegistered = NO;
static NSString *_lastVoipToken = @"";
static NSMutableDictionary<NSString *, RNVoipPushNotificationCompletion> *completionHandlers = nil;

-(instancetype)init
{
    return [[self class] sharedInstance];
}

-(instancetype)initPrivate
{
    if (self = [super init]) {
        _delayedEvents = [NSMutableArray array];
    }
    return self;
}

+(instancetype)sharedInstance
{
    static RNVoipPushNotificationManager *sharedVoipPushManager = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        sharedVoipPushManager = [[self alloc] initPrivate];
    });
    return sharedVoipPushManager;
}

- (void)dealloc
{
    [[NSNotificationCenter defaultCenter] removeObserver:self];
    for (NSString *uuid in [RNVoipPushNotificationManager completionHandlers]) {
        RNVoipPushNotificationCompletion completion = [[RNVoipPushNotificationManager completionHandlers] objectForKey:uuid];
        if (completion) {
            dispatch_async(dispatch_get_main_queue(), ^{
                completion();
            });
        }
    }
    [[RNVoipPushNotificationManager completionHandlers] removeAllObjects];
}

+ (BOOL)requiresMainQueueSetup
{
    return YES;
}

- (NSArray<NSString *> *)supportedEvents
{
    return @[
        RNVoipPushRemoteNotificationsRegisteredEvent,
        RNVoipPushRemoteNotificationReceivedEvent,
        RNVoipPushDidLoadWithEvents
    ];
}

- (void)startObserving
{
    _hasListeners = YES;

    if ([_delayedEvents count] > 0) {
#ifndef RCT_NEW_ARCH_ENABLED
        [self sendEventWithName:RNVoipPushDidLoadWithEvents body:_delayedEvents];
#else
        [self emitOnDidLoadWithEvents:_delayedEvents];
#endif
    }
}

- (void)stopObserving
{
    _hasListeners = NO;
}

- (void)emitTurboEventWithName:(NSString *)name body:(id)body
{
#ifdef RCT_NEW_ARCH_ENABLED
    if ([name isEqualToString:RNVoipPushRemoteNotificationsRegisteredEvent]) {
        if ([body isKindOfClass:[NSString class]]) {
            [self emitOnRemoteNotificationsRegistered:(NSString *)body];
        }
        return;
    }

    if ([name isEqualToString:RNVoipPushRemoteNotificationReceivedEvent]) {
        if ([body isKindOfClass:[NSDictionary class]]) {
            [self emitOnRemoteNotificationReceived:(NSDictionary *)body];
        }
        return;
    }

    if ([name isEqualToString:RNVoipPushDidLoadWithEvents]) {
        if ([body isKindOfClass:[NSArray class]]) {
            [self emitOnDidLoadWithEvents:(NSArray *)body];
        }
        return;
    }
#else
    (void)name;
    (void)body;
#endif
}

- (void)sendEventWithNameWrapper:(NSString *)name body:(id)body
{
    // New-architecture listeners subscribe to codegen event emitters.
    [self emitTurboEventWithName:name body:body];

    // Keep legacy event emitter behavior for backward compatibility.
#ifndef RCT_NEW_ARCH_ENABLED
    if (_hasListeners) {
        [self sendEventWithName:name body:body];
    } else {
        NSDictionary *dictionary = @{
            @"name": name,
            @"data": body
        };
        [_delayedEvents addObject:dictionary];
    }
#else
    NSDictionary *dictionary = @{
        @"name": name,
        @"data": body
    };
    [_delayedEvents addObject:dictionary];
#endif
}

+ (void)voipRegistration
{
    if (_isVoipRegistered) {
#ifdef DEBUG
        RCTLog(@"[RNVoipPushNotificationManager] voipRegistration already registered. _lastVoipToken = %@", _lastVoipToken);
#endif
        RNVoipPushNotificationManager *voipPushManager = [RNVoipPushNotificationManager sharedInstance];
        [voipPushManager sendEventWithNameWrapper:RNVoipPushRemoteNotificationsRegisteredEvent body:_lastVoipToken];
    } else {
        _isVoipRegistered = YES;
#ifdef DEBUG
        RCTLog(@"[RNVoipPushNotificationManager] voipRegistration enter");
#endif
        dispatch_queue_t mainQueue = dispatch_get_main_queue();
        dispatch_async(mainQueue, ^{
            PKPushRegistry *voipRegistry = [[PKPushRegistry alloc] initWithQueue:mainQueue];
            id applicationDelegate = RCTSharedApplication().delegate;
            if (![applicationDelegate conformsToProtocol:@protocol(PKPushRegistryDelegate)]) {
                _isVoipRegistered = NO;
                RCTLogError(@"[RNVoipPushNotificationManager] AppDelegate must conform to PKPushRegistryDelegate. Make sure the Expo config plugin is enabled and run expo prebuild again.");
                return;
            }

            voipRegistry.delegate = (id<PKPushRegistryDelegate>)applicationDelegate;
            voipRegistry.desiredPushTypes = [NSSet setWithObject:PKPushTypeVoIP];
        });
    }
}

+ (void)didUpdatePushCredentials:(PKPushCredentials *)credentials forType:(NSString *)type
{
#ifdef DEBUG
    RCTLog(@"[RNVoipPushNotificationManager] didUpdatePushCredentials token = %@, type = %@", credentials.token, type);
#endif
    NSUInteger voipTokenLength = credentials.token.length;
    if (voipTokenLength == 0) {
        return;
    }

    NSMutableString *hexString = [NSMutableString string];
    const unsigned char *bytes = (const unsigned char *)credentials.token.bytes;
    for (NSUInteger i = 0; i < voipTokenLength; i++) {
        [hexString appendFormat:@"%02x", bytes[i]];
    }

    _lastVoipToken = [hexString copy];
    RNVoipPushNotificationManager *voipPushManager = [RNVoipPushNotificationManager sharedInstance];
    [voipPushManager sendEventWithNameWrapper:RNVoipPushRemoteNotificationsRegisteredEvent body:_lastVoipToken];
}

+ (void)didReceiveIncomingPushWithPayload:(PKPushPayload *)payload forType:(NSString *)type
{
#ifdef DEBUG
    RCTLog(@"[RNVoipPushNotificationManager] didReceiveIncomingPushWithPayload = %@, type = %@", payload.dictionaryPayload, type);
#endif
    RNVoipPushNotificationManager *voipPushManager = [RNVoipPushNotificationManager sharedInstance];
    [voipPushManager sendEventWithNameWrapper:RNVoipPushRemoteNotificationReceivedEvent body:payload.dictionaryPayload];
}

+ (NSMutableDictionary *)completionHandlers
{
    if (completionHandlers == nil) {
        completionHandlers = [NSMutableDictionary new];
    }
    return completionHandlers;
}

+ (void)addCompletionHandler:(NSString *)uuid completionHandler:(RNVoipPushNotificationCompletion)completionHandler
{
    self.completionHandlers[uuid] = completionHandler;
}

+ (void)removeCompletionHandler:(NSString *)uuid
{
    self.completionHandlers[uuid] = nil;
    [self.completionHandlers removeObjectForKey:uuid];
}

RCT_EXPORT_METHOD(registerVoipToken)
{
    if (RCTRunningInAppExtension()) {
        return;
    }

    dispatch_async(dispatch_get_main_queue(), ^{
        [RNVoipPushNotificationManager voipRegistration];
    });
}

RCT_EXPORT_METHOD(onVoipNotificationCompleted:(NSString *)uuid)
{
    RNVoipPushNotificationCompletion completion = [[RNVoipPushNotificationManager completionHandlers] objectForKey:uuid];
    if (completion) {
#ifdef DEBUG
        RCTLog(@"[RNVoipPushNotificationManager] onVoipNotificationCompleted() complete(). uuid = %@", uuid);
#endif
        [RNVoipPushNotificationManager removeCompletionHandler:uuid];
        dispatch_async(dispatch_get_main_queue(), ^{
            completion();
        });
        return;
    }

#ifdef DEBUG
    RCTLog(@"[RNVoipPushNotificationManager] onVoipNotificationCompleted() not found. uuid = %@", uuid);
#endif
}

RCT_EXPORT_METHOD(addListener:(NSString *)eventName)
{
    // Required for NativeEventEmitter compatibility.
    (void)eventName;
}

RCT_EXPORT_METHOD(removeListeners:(double)count)
{
    // Required for NativeEventEmitter compatibility.
    (void)count;
}

#ifdef RCT_NEW_ARCH_ENABLED
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativeRNVoipPushNotificationSpecJSI>(params);
}
#endif

@end
