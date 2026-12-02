export type Lang = 'en' | 'nl' | 'de' | 'fr' | 'es';
export type LangSetting = 'auto' | Lang;

export const LANG_NAMES: Record<LangSetting, string> = {
  auto: 'Auto (Device)',
  en: 'English',
  nl: 'Nederlands',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español'
};

export interface Strings {
  // Header & Hero
  navSettings: string;
  wakeAt: string;
  sleepNow: string;
  wakeUp: string;
  wakeUpAt: string;
  bedLabel: (time: string) => string;
  cycleCount: (c: number) => string;
  durShort: string;
  durIdeal: string;
  durLong: string;
  alarmSummarySingle: (time: string) => string;
  alarmSummaryMulti: (n: number, range: string) => string;
  scheduleSummary: (weekday: string, weekend: string) => string;
  activeLabel: string;
  armedCancel: string;
  setAlarm: string;
  setAlarms: string;
  nightstandMode: string;
  goNow: string;
  inTime: (dur: string) => string;
  agoTime: (dur: string) => string;
  tagShort: string;
  tagBalanced: string;
  tagOptimal: string;
  tagFull: string;

  // Banners & Toasts
  alarmRinging: string;
  stop: string;
  allowFullScreenBanner: string;
  allowBatteryBanner: string;
  lowVolumeBanner: (pct: number) => string;
  allow: string;
  raise: string;
  updateReady: (v: string) => string;
  downloadingVersion: (v: string, pct: number) => string;
  installingVersion: (v: string) => string;
  update: string;
  toastArmedMulti: (n: number, range: string) => string;
  toastArmedSingle: (time: string) => string;
  toastCancelled: string;
  toastStopped: string;
  toastUpToDate: string;
  toastUpToDateVer: (v: string) => string;
  toastAllowInstalls: string;
  toastDownloadFailed: string;
  toastTestScheduled: string;
  toastShifted: (t: string) => string;
  toastSnoozed: string;

  // Settings
  language: string;
  heavySleeper: string;
  alarmsToSet: string;
  spacing: string;
  minShort: (m: number) => string;
  alarmRingtone: string;
  deviceDefault: string;
  gradualFade: string;
  lastAlarmDismiss: string;
  dismissHold: string;
  dismissMath: string;
  testAlarm: string;
  scheduleTitle: string;
  scheduleOff: string;
  scheduleEnable: string;
  scheduleEnableSub: string;
  weekdaysLabel: string;
  weekendsLabel: string;
  autoGuard: string;
  autoSetTitle: string;
  autoSetSub: string;
  bedtimeReminder: string;
  bedtimeReminderSub: string;
  startCheckingAfter: string;
  screenOffWait: string;
  oledNightstand: string;
  silenceNotifs: string;
  silenceNotifsSub: string;
  allowDnd: string;
  toneChimes: string;
  tonePulse: string;
  toneRadar: string;
  testSound: string;
  sleepSettings: string;
  fallAsleepTime: string;
  cycleLength: string;
  history: string;
  clear: string;
  noHistory: string;
  plannedVsActual: (planned: string, actual: string) => string;
  snoozeCount: (n: number) => string;
  autoUpdate: string;
  autoUpdateSub: string;
  checkForUpdates: string;
  updateToVer: (v: string) => string;
  downloadingPct: (pct: number) => string;

  // Nightstand & Ringing
  cancel: string;
  alarmTitle: string;
  endOfCycle: string;
  soundPreview: string;
  snooze9m: string;
  dismiss: string;
}

export const TRANSLATIONS: Record<Lang, Strings> = {
  en: {
    navSettings: 'Settings',
    wakeAt: 'Wake at',
    sleepNow: 'Sleep now',
    wakeUp: 'Wake up',
    wakeUpAt: 'Wake up at',
    bedLabel: (t) => `Bed ${t}`,
    cycleCount: (c) => `${c} cycles`,
    durShort: 'Short',
    durIdeal: 'Ideal',
    durLong: 'Long',
    alarmSummarySingle: (t) => `1 alarm · ${t}`,
    alarmSummaryMulti: (n, r) => `${n} alarms · ${r}`,
    scheduleSummary: (wd, we) => `Schedule · ${wd} / ${we}`,
    activeLabel: 'Active',
    armedCancel: 'Armed · Cancel',
    setAlarm: 'Set alarm',
    setAlarms: 'Set alarms',
    nightstandMode: 'Nightstand mode',
    goNow: 'now',
    inTime: (d) => `in ${d}`,
    agoTime: (d) => `${d} ago`,
    tagShort: 'Short',
    tagBalanced: 'Balanced',
    tagOptimal: 'Ideal',
    tagFull: 'Long',

    alarmRinging: 'Alarm is ringing',
    stop: 'Stop',
    allowFullScreenBanner: 'Allow full-screen alarms so wake screens appear over lockscreen',
    allowBatteryBanner: 'Disable battery optimization so alarms never get frozen overnight',
    lowVolumeBanner: (pct) => `Alarm volume is low (${pct}%)`,
    allow: 'Allow',
    raise: 'Raise',
    updateReady: (v) => `Update ready: v${v}`,
    downloadingVersion: (v, pct) => `Downloading v${v}... ${pct}%`,
    installingVersion: (v) => `Installing v${v}...`,
    update: 'Update',
    toastArmedMulti: (n, r) => `Armed ${n} alarms (${r})`,
    toastArmedSingle: (t) => `Alarm set for ${t}`,
    toastCancelled: 'Alarms cancelled',
    toastStopped: 'Alarm stopped',
    toastUpToDate: 'Up to date',
    toastUpToDateVer: (v) => `Up to date (v${v})`,
    toastAllowInstalls: 'Allow installs from luna, then tap Update',
    toastDownloadFailed: 'Update download failed',
    toastTestScheduled: 'Test alarm in 3s',
    toastShifted: (t) => `Shifted to ${t}`,
    toastSnoozed: 'Snoozed 9m',

    language: 'Language',
    heavySleeper: 'Alarms',
    alarmsToSet: 'Backup alarms',
    spacing: 'Spacing',
    minShort: (m) => `${m} min`,
    alarmRingtone: 'Alarm ringtone',
    deviceDefault: 'Device default',
    gradualFade: 'Gradual volume ramp (30s)',
    lastAlarmDismiss: 'Last alarm dismiss',
    dismissHold: 'Hold 2s',
    dismissMath: 'Math',
    testAlarm: 'Test alarm (3s)',
    scheduleTitle: 'Repeating schedule',
    scheduleOff: 'Off',
    scheduleEnable: 'Auto-arm daily',
    scheduleEnableSub: 'Arms your alarms automatically each day',
    weekdaysLabel: 'Weekdays',
    weekendsLabel: 'Weekends',
    autoGuard: 'Auto-Guard',
    autoSetTitle: 'Auto-set if forgotten',
    autoSetSub: 'On charger + screen off',
    bedtimeReminder: 'Bedtime reminder',
    bedtimeReminderSub: 'Silent ping if no alarm set',
    startCheckingAfter: 'Start checking after',
    screenOffWait: 'Screen-off wait',
    oledNightstand: 'OLED Nightstand',
    silenceNotifs: 'Silence notifications',
    silenceNotifsSub: 'Calls & alarms still ring',
    allowDnd: 'Allow DND access',
    toneChimes: 'Soft Chimes',
    tonePulse: 'Warm Pulse',
    toneRadar: 'Clear Beep',
    testSound: 'Test sound',
    sleepSettings: 'Sleep & Language',
    fallAsleepTime: 'Time to fall asleep',
    cycleLength: 'Sleep cycle length',
    history: 'History',
    clear: 'Clear',
    noHistory: 'No sessions yet.',
    plannedVsActual: (p, a) => `Planned ${p} · Up ${a}`,
    snoozeCount: (n) => `${n}x snooze`,
    autoUpdate: 'Auto-update',
    autoUpdateSub: 'Download new versions automatically',
    checkForUpdates: 'Check for updates',
    updateToVer: (v) => `Update to v${v}`,
    downloadingPct: (pct) => `Downloading ${pct}%`,

    cancel: 'Cancel',
    alarmTitle: 'Wake up',
    endOfCycle: 'End of sleep cycle',
    soundPreview: 'Sound preview',
    snooze9m: 'Snooze 9m',
    dismiss: 'Dismiss'
  },

  nl: {
    navSettings: 'Instellingen',
    wakeAt: 'Wekker',
    sleepNow: 'Nu slapen',
    wakeUp: 'Wakker om',
    wakeUpAt: 'Wakker om',
    bedLabel: (t) => `Bed ${t}`,
    cycleCount: (c) => `${c} cycli`,
    durShort: 'Kort',
    durIdeal: 'Ideaal',
    durLong: 'Lang',
    alarmSummarySingle: (t) => `1 wekker · ${t}`,
    alarmSummaryMulti: (n, r) => `${n} wekkers · ${r}`,
    scheduleSummary: (wd, we) => `Schema · ${wd} / ${we}`,
    activeLabel: 'Actief',
    armedCancel: 'Actief · Annuleer',
    setAlarm: 'Zet wekker',
    setAlarms: 'Zet wekkers',
    nightstandMode: 'Nachtklok',
    goNow: 'nu',
    inTime: (d) => `over ${d}`,
    agoTime: (d) => `${d} geleden`,
    tagShort: 'Kort',
    tagBalanced: 'Balans',
    tagOptimal: 'Ideaal',
    tagFull: 'Lang',

    alarmRinging: 'Wekker gaat af',
    stop: 'Stop',
    allowFullScreenBanner: 'Sta volledig scherm toe zodat wekkers over het vergrendelscherm verschijnen',
    allowBatteryBanner: 'Schakel batterijbeperking uit zodat wekkers betrouwbaar blijven',
    lowVolumeBanner: (pct) => `Wekkervolume is laag (${pct}%)`,
    allow: 'Toestaan',
    raise: 'Verhoog',
    updateReady: (v) => `Update klaar: v${v}`,
    downloadingVersion: (v, pct) => `Downloaden v${v}... ${pct}%`,
    installingVersion: (v) => `Installeren v${v}...`,
    update: 'Update',
    toastArmedMulti: (n, r) => `${n} wekkers gezet (${r})`,
    toastArmedSingle: (t) => `Wekker gezet op ${t}`,
    toastCancelled: 'Wekkers geannuleerd',
    toastStopped: 'Wekker gestopt',
    toastUpToDate: 'Up-to-date',
    toastUpToDateVer: (v) => `Up-to-date (v${v})`,
    toastAllowInstalls: 'Sta installaties vanuit luna toe en tik nogmaals op Update',
    toastDownloadFailed: 'Downloaden mislukt',
    toastTestScheduled: 'Testwekker over 3s',
    toastShifted: (t) => `Verzet naar ${t}`,
    toastSnoozed: '9m gesnoozed',

    language: 'Taal',
    heavySleeper: 'Wekkers',
    alarmsToSet: 'Extra wekkers',
    spacing: 'Tussenpoos',
    minShort: (m) => `${m} min`,
    alarmRingtone: 'Wekkergeluid',
    deviceDefault: 'Standaard apparaat',
    gradualFade: 'Langzaam harder (30s)',
    lastAlarmDismiss: 'Laatste wekker stoppen',
    dismissHold: '2s vasthouden',
    dismissMath: 'Rekensom',
    testAlarm: 'Test wekker (3s)',
    scheduleTitle: 'Herhalend schema',
    scheduleOff: 'Uit',
    scheduleEnable: 'Dagelijks automatisch',
    scheduleEnableSub: 'Zet je wekkers elke dag automatisch aan',
    weekdaysLabel: 'Werkdagen',
    weekendsLabel: 'Weekend',
    autoGuard: 'Auto-Guard',
    autoSetTitle: 'Automatisch bij vergeten',
    autoSetSub: 'Aan lader + scherm uit',
    bedtimeReminder: 'Bedtijdherinnering',
    bedtimeReminderSub: 'Stille melding als er geen wekker staat',
    startCheckingAfter: 'Controleren vanaf',
    screenOffWait: 'Wachttijd scherm uit',
    oledNightstand: 'OLED Nachtklok',
    silenceNotifs: 'Meldingen dempen',
    silenceNotifsSub: 'Oproepen & wekkers blijven hoorbaar',
    allowDnd: 'Niet storen toestaan',
    toneChimes: 'Zachte Klanken',
    tonePulse: 'Warme Puls',
    toneRadar: 'Heldere Piep',
    testSound: 'Test geluid',
    sleepSettings: 'Slaap & Taal',
    fallAsleepTime: 'Inslaaptijd',
    cycleLength: 'Duur slaapcyclus',
    history: 'Geschiedenis',
    clear: 'Wissen',
    noHistory: 'Nog geen sessies.',
    plannedVsActual: (p, a) => `Gepland ${p} · Op ${a}`,
    snoozeCount: (n) => `${n}x snooze`,
    autoUpdate: 'Automatisch updaten',
    autoUpdateSub: 'Nieuwe versies automatisch downloaden',
    checkForUpdates: 'Zoek updates',
    updateToVer: (v) => `Update naar v${v}`,
    downloadingPct: (pct) => `Downloaden ${pct}%`,

    cancel: 'Annuleer',
    alarmTitle: 'Wakker worden',
    endOfCycle: 'Einde slaapcyclus',
    soundPreview: 'Geluidstest',
    snooze9m: 'Snooze 9m',
    dismiss: 'Stoppen'
  },

  de: {
    navSettings: 'Einstellungen',
    wakeAt: 'Weckzeit',
    sleepNow: 'Jetzt schlafen',
    wakeUp: 'Aufwachen',
    wakeUpAt: 'Aufwachen um',
    bedLabel: (t) => `Bett ${t}`,
    cycleCount: (c) => `${c} Zyklen`,
    durShort: 'Kurz',
    durIdeal: 'Ideal',
    durLong: 'Lang',
    alarmSummarySingle: (t) => `1 Wecker · ${t}`,
    alarmSummaryMulti: (n, r) => `${n} Wecker · ${r}`,
    scheduleSummary: (wd, we) => `Zeitplan · ${wd} / ${we}`,
    activeLabel: 'Aktiv',
    armedCancel: 'Aktiv · Abbrechen',
    setAlarm: 'Wecker stellen',
    setAlarms: 'Wecker stellen',
    nightstandMode: 'Nachtmodus',
    goNow: 'jetzt',
    inTime: (d) => `in ${d}`,
    agoTime: (d) => `vor ${d}`,
    tagShort: 'Kurz',
    tagBalanced: 'Ausgewogen',
    tagOptimal: 'Ideal',
    tagFull: 'Lang',

    alarmRinging: 'Wecker klingelt',
    stop: 'Stopp',
    allowFullScreenBanner: 'Vollbild-Wecker erlauben, damit der Sperrbildschirm geweckt wird',
    allowBatteryBanner: 'Akku-Optimierung deaktivieren für zuverlässige Wecker',
    lowVolumeBanner: (pct) => `Weckerlautstärke ist niedrig (${pct}%)`,
    allow: 'Erlauben',
    raise: 'Erhöhen',
    updateReady: (v) => `Update bereit: v${v}`,
    downloadingVersion: (v, pct) => `Lade v${v}... ${pct}%`,
    installingVersion: (v) => `Installiere v${v}...`,
    update: 'Update',
    toastArmedMulti: (n, r) => `${n} Wecker gestellt (${r})`,
    toastArmedSingle: (t) => `Wecker gestellt für ${t}`,
    toastCancelled: 'Wecker abgebrochen',
    toastStopped: 'Wecker gestoppt',
    toastUpToDate: 'Aktuell',
    toastUpToDateVer: (v) => `Aktuell (v${v})`,
    toastAllowInstalls: 'Installationen aus luna erlauben und erneut auf Update tippen',
    toastDownloadFailed: 'Download fehlgeschlagen',
    toastTestScheduled: 'Testwecker in 3s',
    toastShifted: (t) => `Verschoben auf ${t}`,
    toastSnoozed: '9m Schlummern',

    language: 'Sprache',
    heavySleeper: 'Wecker',
    alarmsToSet: 'Zusätzliche Wecker',
    spacing: 'Abstand',
    minShort: (m) => `${m} Min.`,
    alarmRingtone: 'Weckton',
    deviceDefault: 'Gerätestandard',
    gradualFade: 'Sanft ansteigend (30s)',
    lastAlarmDismiss: 'Letzten Wecker stoppen',
    dismissHold: '2s halten',
    dismissMath: 'Mathe',
    testAlarm: 'Wecker testen (3s)',
    scheduleTitle: 'Zeitplan',
    scheduleOff: 'Aus',
    scheduleEnable: 'Täglich automatisch',
    scheduleEnableSub: 'Stellt deine Wecker jeden Tag automatisch',
    weekdaysLabel: 'Werktags',
    weekendsLabel: 'Wochenende',
    autoGuard: 'Auto-Guard',
    autoSetTitle: 'Automatisch bei Vergessen',
    autoSetSub: 'Am Ladegerät + Bildschirm aus',
    bedtimeReminder: 'Schlafenszeit-Hinweis',
    bedtimeReminderSub: 'Stille Nachricht ohne Wecker',
    startCheckingAfter: 'Prüfen ab',
    screenOffWait: 'Wartezeit',
    oledNightstand: 'OLED Nachtuhr',
    silenceNotifs: 'Benachrichtigungen stumm',
    silenceNotifsSub: 'Anrufe & Wecker klingeln weiter',
    allowDnd: 'Bitte nicht stören erlauben',
    toneChimes: 'Sanfte Klänge',
    tonePulse: 'Warmer Puls',
    toneRadar: 'Klarer Ton',
    testSound: 'Ton testen',
    sleepSettings: 'Schlaf & Sprache',
    fallAsleepTime: 'Einschlafzeit',
    cycleLength: 'Zykluslänge',
    history: 'Verlauf',
    clear: 'Löschen',
    noHistory: 'Noch keine Einträge.',
    plannedVsActual: (p, a) => `Geplant ${p} · Wach ${a}`,
    snoozeCount: (n) => `${n}x Schlummern`,
    autoUpdate: 'Auto-Update',
    autoUpdateSub: 'Neue Versionen automatisch laden',
    checkForUpdates: 'Nach Updates suchen',
    updateToVer: (v) => `Auf v${v} aktualisieren`,
    downloadingPct: (pct) => `Lade ${pct}%`,

    cancel: 'Abbrechen',
    alarmTitle: 'Aufwachen',
    endOfCycle: 'Zyklusende',
    soundPreview: 'Tonvorschau',
    snooze9m: '9m Schlummern',
    dismiss: 'Aus'
  },

  fr: {
    navSettings: 'Réglages',
    wakeAt: 'Réveil',
    sleepNow: 'Dormir',
    wakeUp: 'Réveil',
    wakeUpAt: 'Réveil à',
    bedLabel: (t) => `Coucher ${t}`,
    cycleCount: (c) => `${c} cycles`,
    durShort: 'Court',
    durIdeal: 'Idéal',
    durLong: 'Long',
    alarmSummarySingle: (t) => `1 alarme · ${t}`,
    alarmSummaryMulti: (n, r) => `${n} alarmes · ${r}`,
    scheduleSummary: (wd, we) => `Planning · ${wd} / ${we}`,
    activeLabel: 'Actif',
    armedCancel: 'Actif · Annuler',
    setAlarm: 'Activer alarme',
    setAlarms: 'Activer alarmes',
    nightstandMode: 'Mode nuit',
    goNow: 'maintenant',
    inTime: (d) => `dans ${d}`,
    agoTime: (d) => `il y a ${d}`,
    tagShort: 'Court',
    tagBalanced: 'Équilibré',
    tagOptimal: 'Idéal',
    tagFull: 'Long',

    alarmRinging: 'Alarme en cours',
    stop: 'Arrêter',
    allowFullScreenBanner: 'Autoriser le plein écran pour afficher le réveil sur écran verrouillé',
    allowBatteryBanner: 'Désactiver la restriction batterie pour des alarmes fiables',
    lowVolumeBanner: (pct) => `Volume alarme bas (${pct}%)`,
    allow: 'Autoriser',
    raise: 'Monter',
    updateReady: (v) => `Mise à jour prête : v${v}`,
    downloadingVersion: (v, pct) => `Téléchargement v${v}... ${pct}%`,
    installingVersion: (v) => `Installation v${v}...`,
    update: 'Mettre à jour',
    toastArmedMulti: (n, r) => `${n} alarmes activées (${r})`,
    toastArmedSingle: (t) => `Alarme réglée pour ${t}`,
    toastCancelled: 'Alarmes annulées',
    toastStopped: 'Alarme arrêtée',
    toastUpToDate: 'À jour',
    toastUpToDateVer: (v) => `À jour (v${v})`,
    toastAllowInstalls: 'Autorisez les installations depuis luna puis relancez',
    toastDownloadFailed: 'Échec du téléchargement',
    toastTestScheduled: 'Test alarme dans 3s',
    toastShifted: (t) => `Décalé à ${t}`,
    toastSnoozed: 'Répétition 9m',

    language: 'Langue',
    heavySleeper: 'Alarmes',
    alarmsToSet: 'Alarmes de secours',
    spacing: 'Intervalle',
    minShort: (m) => `${m} min`,
    alarmRingtone: 'Sonnerie alarme',
    deviceDefault: 'Par défaut',
    gradualFade: 'Volume progressif (30s)',
    lastAlarmDismiss: 'Arrêt dernière alarme',
    dismissHold: 'Maintenir 2s',
    dismissMath: 'Calcul',
    testAlarm: 'Tester alarme (3s)',
    scheduleTitle: 'Planning répété',
    scheduleOff: 'Off',
    scheduleEnable: 'Activer chaque jour',
    scheduleEnableSub: 'Programme automatiquement vos alarmes',
    weekdaysLabel: 'Semaine',
    weekendsLabel: 'Week-end',
    autoGuard: 'Auto-Guard',
    autoSetTitle: 'Auto-réveil si oublié',
    autoSetSub: 'En charge + écran éteint',
    bedtimeReminder: 'Rappel coucher',
    bedtimeReminderSub: 'Alerte discrète sans alarme',
    startCheckingAfter: 'Vérifier après',
    screenOffWait: 'Délai écran éteint',
    oledNightstand: 'Horloge OLED',
    silenceNotifs: 'Couper notifications',
    silenceNotifsSub: 'Appels et alarmes actifs',
    allowDnd: 'Autoriser Ne pas déranger',
    toneChimes: 'Carillon doux',
    tonePulse: 'Impulsion',
    toneRadar: 'Bip clair',
    testSound: 'Tester le son',
    sleepSettings: 'Sommeil & Langue',
    fallAsleepTime: 'Temps d’endormissement',
    cycleLength: 'Durée d’un cycle',
    history: 'Historique',
    clear: 'Effacer',
    noHistory: 'Aucune session.',
    plannedVsActual: (p, a) => `Prévu ${p} · Levé ${a}`,
    snoozeCount: (n) => `${n}x snooze`,
    autoUpdate: 'Mise à jour auto',
    autoUpdateSub: 'Télécharger automatiquement',
    checkForUpdates: 'Vérifier les mises à jour',
    updateToVer: (v) => `Passer à v${v}`,
    downloadingPct: (pct) => `Téléchargement ${pct}%`,

    cancel: 'Annuler',
    alarmTitle: 'Réveil',
    endOfCycle: 'Fin du cycle',
    soundPreview: 'Aperçu sonore',
    snooze9m: 'Répéter 9m',
    dismiss: 'Arrêter'
  },

  es: {
    navSettings: 'Ajustes',
    wakeAt: 'Despertar',
    sleepNow: 'Dormir ya',
    wakeUp: 'Despertar',
    wakeUpAt: 'Despertar a las',
    bedLabel: (t) => `Dormir ${t}`,
    cycleCount: (c) => `${c} ciclos`,
    durShort: 'Corto',
    durIdeal: 'Ideal',
    durLong: 'Largo',
    alarmSummarySingle: (t) => `1 alarma · ${t}`,
    alarmSummaryMulti: (n, r) => `${n} alarmas · ${r}`,
    scheduleSummary: (wd, we) => `Horario · ${wd} / ${we}`,
    activeLabel: 'Activa',
    armedCancel: 'Activa · Cancelar',
    setAlarm: 'Poner alarma',
    setAlarms: 'Poner alarmas',
    nightstandMode: 'Modo noche',
    goNow: 'ahora',
    inTime: (d) => `en ${d}`,
    agoTime: (d) => `hace ${d}`,
    tagShort: 'Corto',
    tagBalanced: 'Equilibrado',
    tagOptimal: 'Ideal',
    tagFull: 'Largo',

    alarmRinging: 'Alarma sonando',
    stop: 'Parar',
    allowFullScreenBanner: 'Permite pantalla completa para mostrar la alarma sobre el bloqueo',
    allowBatteryBanner: 'Desactiva el límite de batería para que las alarmas no se congelen',
    lowVolumeBanner: (pct) => `Volumen de alarma bajo (${pct}%)`,
    allow: 'Permitir',
    raise: 'Subir',
    updateReady: (v) => `Actualización lista: v${v}`,
    downloadingVersion: (v, pct) => `Descargando v${v}... ${pct}%`,
    installingVersion: (v) => `Instalando v${v}...`,
    update: 'Actualizar',
    toastArmedMulti: (n, r) => `${n} alarmas activadas (${r})`,
    toastArmedSingle: (t) => `Alarma puesta para las ${t}`,
    toastCancelled: 'Alarmas canceladas',
    toastStopped: 'Alarma detenida',
    toastUpToDate: 'Al día',
    toastUpToDateVer: (v) => `Al día (v${v})`,
    toastAllowInstalls: 'Permite instalaciones desde luna y pulsa Actualizar',
    toastDownloadFailed: 'Error al descargar',
    toastTestScheduled: 'Alarma de prueba en 3s',
    toastShifted: (t) => `Movido a ${t}`,
    toastSnoozed: 'Pospuesto 9m',

    language: 'Idioma',
    heavySleeper: 'Alarmas',
    alarmsToSet: 'Alarmas extra',
    spacing: 'Intervalo',
    minShort: (m) => `${m} min`,
    alarmRingtone: 'Tono de alarma',
    deviceDefault: 'Predeterminado',
    gradualFade: 'Volumen gradual (30s)',
    lastAlarmDismiss: 'Apagar última alarma',
    dismissHold: 'Mantener 2s',
    dismissMath: 'Cálculo',
    testAlarm: 'Probar alarma (3s)',
    scheduleTitle: 'Horario repetido',
    scheduleOff: 'Off',
    scheduleEnable: 'Activar cada día',
    scheduleEnableSub: 'Programa tus alarmas automáticamente',
    weekdaysLabel: 'Entre semana',
    weekendsLabel: 'Fin de semana',
    autoGuard: 'Auto-Guard',
    autoSetTitle: 'Auto-alarma si olvidas',
    autoSetSub: 'Cargando + pantalla apagada',
    bedtimeReminder: 'Recordatorio',
    bedtimeReminderSub: 'Aviso silencioso sin alarma',
    startCheckingAfter: 'Revisar desde',
    screenOffWait: 'Espera pantalla apagada',
    oledNightstand: 'Modo noche OLED',
    silenceNotifs: 'Silenciar notificaciones',
    silenceNotifsSub: 'Llamadas y alarmas suenan',
    allowDnd: 'Permitir No molestar',
    toneChimes: 'Campanas',
    tonePulse: 'Pulso',
    toneRadar: 'Tono claro',
    testSound: 'Probar sonido',
    sleepSettings: 'Sueño e Idioma',
    fallAsleepTime: 'Tiempo para dormirse',
    cycleLength: 'Duración del ciclo',
    history: 'Historial',
    clear: 'Borrar',
    noHistory: 'Sin sesiones aún.',
    plannedVsActual: (p, a) => `Previsto ${p} · Arriba ${a}`,
    snoozeCount: (n) => `${n}x posp.`,
    autoUpdate: 'Auto-actualizar',
    autoUpdateSub: 'Descargar nuevas versiones automáticamente',
    checkForUpdates: 'Buscar actualizaciones',
    updateToVer: (v) => `Actualizar a v${v}`,
    downloadingPct: (pct) => `Descargando ${pct}%`,

    cancel: 'Cancelar',
    alarmTitle: 'Despertar',
    endOfCycle: 'Fin del ciclo',
    soundPreview: 'Prueba de sonido',
    snooze9m: 'Posponer 9m',
    dismiss: 'Apagar'
  }
};

export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'en';
  const raw = (navigator.language || 'en').slice(0, 2).toLowerCase();
  if (raw === 'nl' || raw === 'de' || raw === 'fr' || raw === 'es') return raw;
  return 'en';
}
