// Minimal zero-ad compatibility shims for game pages that expect third-party
// portal SDKs. Reads data-compat from the loading <script> tag and registers
// safe no-op globals whose promises resolve immediately with no network calls.
(() => {
  const script = document.currentScript;
  const raw = (script && script.dataset && script.dataset.compat) || "";
  const compat = new Set(
    raw
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean)
  );
  if (!compat.size) return;

  const noop = () => {};
  const resolveVoid = () => Promise.resolve();
  const resolveFalse = () => Promise.resolve(false);
  const resolveTrue = () => Promise.resolve(true);

  if (compat.has("poki") && !window.PokiSDK) {
    window.PokiSDK = {
      init: resolveVoid,
      initWithVideoHB: resolveVoid,
      gameLoadingStart: noop,
      gameLoadingFinished: noop,
      gameLoadingProgress: noop,
      gameplayStart: noop,
      gameplayStop: noop,
      roundStart: noop,
      roundEnd: noop,
      happyTime: noop,
      customEvent: noop,
      commercialBreak: resolveVoid,
      rewardedBreak: resolveFalse,
      displayAd: noop,
      destroyAd: noop,
      getLeaderboard: () => Promise.resolve([]),
      shareableURL: (params) => Promise.resolve(String((params && params.url) || location.href)),
      getURLParam: (name) => new URLSearchParams(location.search).get(name) || "",
      getLanguage: () => navigator.language || "en",
      isAdBlocked: () => false,
      enableEventTracking: noop,
      logError: noop,
      measure: noop,
      captureError: noop,
      muteAd: noop,
      setDebug: noop,
      setDebugTouchOverlayController: noop,
      openExternalLink: noop,
    };
  }

  if (compat.has("gamedistribution") && !window.gdsdk) {
    const fire = (name, status) => {
      const cb = window.GD_OPTIONS && window.GD_OPTIONS.onEvent;
      if (typeof cb === "function") {
        try {
          cb({ name, message: "", status: status || "success" });
        } catch {}
      }
    };
    window.gdsdk = {
      AdType: { Interstitial: "interstitial", Rewarded: "rewarded", Display: "display" },
      showAd: (type) => {
        if (type === "rewarded") fire("SDK_REWARDED_WATCH_COMPLETE");
        fire("SDK_GAME_START");
        return Promise.resolve();
      },
      showBanner: resolveVoid,
      hideBanner: resolveVoid,
      preloadAd: resolveVoid,
      cancelAd: resolveVoid,
      openConsole: noop,
      sendEvent: resolveVoid,
      getSession: () => Promise.resolve({}),
    };
  }

  if (compat.has("crazygames") && !window.CrazyGames) {
    const adModule = {
      requestAd: (_type, cb) => {
        if (cb && typeof cb.adStarted === "function") cb.adStarted();
        if (cb && typeof cb.adFinished === "function") cb.adFinished();
      },
      hasAdblock: resolveFalse,
    };
    const gameModule = {
      gameplayStart: noop,
      gameplayStop: noop,
      happytime: noop,
      sdkGameLoadingStart: noop,
      sdkGameLoadingStop: noop,
      loadingStart: noop,
      loadingStop: noop,
      inviteLink: () => location.href,
      showInviteButton: noop,
      hideInviteButton: noop,
      getInviteParam: (name) => new URLSearchParams(location.search).get(name) || null,
      settings: { disableChat: false, muteAudio: false },
      addSettingsChangeListener: noop,
      removeSettingsChangeListener: noop,
    };
    const sdk = {
      environment: "disabled",
      isQaTool: false,
      init: resolveVoid,
      ad: adModule,
      banner: {
        requestBanner: resolveVoid,
        requestResponsiveBanner: resolveVoid,
        clearBanner: noop,
        clearAllBanners: noop,
      },
      game: gameModule,
      user: {
        isUserAccountAvailable: false,
        systemInfo: {
          countryCode: "US",
          locale: navigator.language || "en-US",
          device: { type: "desktop" },
          os: { name: "", version: "" },
          browser: { name: "", version: "" },
          applicationType: "web",
        },
        getUser: () => Promise.resolve(null),
        getUserToken: () => Promise.resolve(null),
        getXsollaUserToken: () => Promise.resolve(null),
        showAuthPrompt: () => Promise.resolve(null),
        showAccountLinkPrompt: () => Promise.resolve({ response: "no" }),
        addAuthListener: noop,
        removeAuthListener: noop,
        listFriends: () => Promise.resolve({ friends: [], page: 0, total: 0 }),
      },
      data: {
        clear: () => localStorage.clear(),
        getItem: (k) => localStorage.getItem(k),
        removeItem: (k) => localStorage.removeItem(k),
        setItem: (k, v) => localStorage.setItem(k, v),
      },
      getInstance: () => sdk,
    };
    window.CrazyGames = {
      SDK: sdk,
      CrazySDK: { getInstance: () => sdk },
    };
  }

  if (compat.has("yandex") && !window.YaGames) {
    const storage = {
      getItem: (k) => localStorage.getItem(k),
      setItem: (k, v) => localStorage.setItem(k, v),
      removeItem: (k) => localStorage.removeItem(k),
      clear: () => localStorage.clear(),
    };
    const player = {
      getMode: () => "lite",
      getName: () => "Player",
      getPhoto: () => "",
      getUniqueID: () => "local",
      getData: () => Promise.resolve({}),
      setData: resolveVoid,
      getStats: () => Promise.resolve({}),
      setStats: resolveVoid,
      incrementStats: () => Promise.resolve({}),
      getPayingStatus: () => "unknown",
    };
    const ysdk = {
      environment: {
        app: { id: "local" },
        browser: { lang: (navigator.language || "en").slice(0, 2) },
        i18n: { lang: (navigator.language || "en").slice(0, 2), tld: "com" },
        payload: "",
      },
      deviceInfo: {
        type: "desktop",
        isDesktop: () => true,
        isMobile: () => false,
        isTablet: () => false,
        isTV: () => false,
      },
      features: {
        LoadingAPI: { ready: noop },
        GameplayAPI: { start: noop, stop: noop },
        GamesAPI: { getAllGames: () => Promise.resolve({ games: [], developerURL: "" }) },
      },
      adv: {
        showFullscreenAdv: (opts) => {
          if (opts && opts.callbacks && typeof opts.callbacks.onClose === "function") {
            opts.callbacks.onClose(false);
          }
        },
        showRewardedVideo: (opts) => {
          if (opts && opts.callbacks && typeof opts.callbacks.onClose === "function") {
            opts.callbacks.onClose();
          }
        },
        showBannerAdv: () => Promise.resolve({ stickyAdvIsShowing: false }),
        hideBannerAdv: () => Promise.resolve({ stickyAdvIsShowing: false }),
        getBannerAdvStatus: () => Promise.resolve({ stickyAdvIsShowing: false, reason: "UNKNOWN" }),
      },
      getPlayer: () => Promise.resolve(player),
      getStorage: () => Promise.resolve(storage),
      getPayments: () => Promise.reject(new Error("Payments unavailable")),
      getLeaderboards: () =>
        Promise.resolve({
          getLeaderboardDescription: () => Promise.resolve({}),
          setLeaderboardScore: resolveVoid,
          getLeaderboardPlayerEntry: () => Promise.reject(new Error("No entry")),
          getLeaderboardEntries: () => Promise.resolve({ entries: [], ranges: [], userRank: 0 }),
        }),
      feedback: {
        canReview: () => Promise.resolve({ value: false, reason: "UNKNOWN" }),
        requestReview: () => Promise.resolve({ feedbackSent: false }),
      },
      shortcut: {
        canShowPrompt: () => Promise.resolve({ canShow: false }),
        showPrompt: () => Promise.resolve({ outcome: "rejected" }),
      },
      isAvailableMethod: () => Promise.resolve(false),
      on: noop,
      off: noop,
      dispatchEvent: noop,
      screen: { fullscreen: { status: "off", request: resolveVoid, exit: resolveVoid } },
      clipboard: { writeText: resolveVoid },
      serverTime: () => Date.now(),
    };
    window.YaGames = {
      init: () => Promise.resolve(ysdk),
    };
  }

  if (compat.has("famobi") && !window.famobi) {
    window.famobi = {
      getCurrentLanguage: () => (navigator.language || "en").slice(0, 2),
      getVolume: () => 1,
      hasRewardedAd: () => false,
      showAd: (cb) => {
        if (typeof cb === "function") cb();
        return Promise.resolve();
      },
      rewardedAd: (cb) => {
        if (typeof cb === "function") cb();
        return Promise.resolve({ adDidLoad: false, rewardGranted: false });
      },
      gameReady: noop,
      playerReady: noop,
      submitHighscore: noop,
      levelUp: noop,
      log: noop,
      warn: noop,
      error: noop,
      moreGamesLink: noop,
      openExternalLink: noop,
      getMoreGamesButtonImage: () => "",
      showMoreGamesButton: () => false,
      localStorage: window.localStorage,
      sessionStorage: window.sessionStorage,
      onRequest: noop,
      hasFeature: () => false,
      adapters: {
        run: noop,
        add: noop,
        has: () => false,
      },
    };
    window.famobi_analytics = {
      trackScreen: resolveVoid,
      trackEvent: resolveVoid,
      trackStats: resolveVoid,
    };
  }
})();
