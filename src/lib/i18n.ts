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
  // Nav & header
  navSleep: string;
  navBedtime: string;
  navSettings: string;
  toSleepPill: (m: number) => string;
  alarmsShort: (n: number) => string;

  // Sleep now
  asleepAround: (time: string) => string;
  latestWake: string;
  latestWakeSub: string;
  bestBefore: (time: string, cycles: number) => string;
  modeSleep: string;
  modeNap: string;
  wakeTimes: string;
  napTimes: string;
  cyclesUnit: (m: number) => string;
  cycleCount: (c: number) => string;
  napDuration: (m: number) => string;
  tagShort: string;
  tagBalanced: string;
  tagOptimal: string;
  tagFull: string;
  tagMicro: string;
  tagPower: string;
  tagRefresh: string;
  tagFullNap: string;
  tagBefore: (t: string) => string;

  // Actions
  setAlarmSingle: (t: string) => string;
  setAlarmMulti: (n: number, t: string) => string;
  armNightstand: (t: string) => string;
  nightstandMode: string;
  setInClock: string;
  calendarAlert: string;

  // Bedtime planner
  wantToWakeAt: string;
  includesFallAsleep: (m: number) => string;
  optimalBedtime: string;
  nextBestBedtime: string;
  forDurationCycles: (dur: string, c: number) => string;
  bedtimeHint: (bed: string, wake: string) => string;
  lastCaffeine: (t: string) => string;
  allBedtimes: string;
  wakeLabel: (t: string) => string;
  setWakeAlarmSingle: (t: string) => string;
  setWakeAlarmMulti: (n: number, t: string) => string;
  remindAt: (t: string) => string;
  goNow: string;
  inTime: (dur: string) => string;
  agoTime: (dur: string) => string;

  // Settings
  language: string;
  heavySleeper: string;
  singleAlarm: string;
  multiAlarmSummary: (n: number, gap: number) => string;
  alarmsToSet: string;
  spacing: string;
  minShort: (m: number) => string;
  preview: string;
  sleepSettings: string;
  fallAsleepTime: string;
  cycleLength: string;
  alarmTone: string;
  toneChimes: string;
  tonePulse: string;
  toneRadar: string;
  gradualFade: string;
  testSound: string;
  history: string;
  clear: string;
  noHistory: string;

  // Nightstand & ringing
  wakeLockOn: string;
  screenAwake: string;
  bgAudio: string;
  alarmAt: (t: string) => string;
  remaining: (dur: string) => string;
  tapToDim: string;
  brownNoise: string;
  plus10: string;
  cancel: string;
  alarmTitle: string;
  endOfCycle: string;
  soundPreview: string;
  snooze9m: string;
  dismiss: string;

  // Toasts
  toastSettingMulti: (n: number, t: string) => string;
  toastSetProgress: (cur: number, tot: number, t: string) => string;
  toastOpeningClock: (t: string) => string;
  toastCopiedApk: (t: string) => string;
  toastSavedCal: (t: string) => string;
  toastSavedReminder: (t: string) => string;
  toastShifted: (t: string) => string;
  toastSnoozed: string;
}

export const TRANSLATIONS: Record<Lang, Strings> = {
  en: {
    navSleep: 'Sleep Now',
    navBedtime: 'Bedtime',
    navSettings: 'Settings',
    toSleepPill: (m) => `${m}m to sleep`,
    alarmsShort: (n) => `${n} alarms`,
    asleepAround: (t) => `Asleep around ${t}`,
    latestWake: 'Wake up by',
    latestWakeSub: 'Auto-pick best cycle before time',
    bestBefore: (t, c) => `Best cycle ends at ${t} (${c} cycles)`,
    modeSleep: 'Sleep',
    modeNap: 'Nap',
    wakeTimes: 'Wake Times',
    napTimes: 'Nap Wake Times',
    cyclesUnit: (m) => `${m}m cycles`,
    cycleCount: (c) => `${c} cycles`,
    napDuration: (m) => `${m}m nap`,
    tagShort: 'Short',
    tagBalanced: 'Balanced',
    tagOptimal: 'Optimal',
    tagFull: 'Full',
    tagMicro: 'Micro',
    tagPower: 'Power',
    tagRefresh: 'Refresh',
    tagFullNap: '1 cycle',
    tagBefore: (t) => `Before ${t}`,
    setAlarmSingle: (t) => `Set Alarm · ${t}`,
    setAlarmMulti: (n, t) => `Set ${n} Alarms · ${t}`,
    armNightstand: (t) => `Nightstand · ${t}`,
    nightstandMode: 'Nightstand',
    setInClock: 'Set in Clock',
    calendarAlert: 'Calendar',
    wantToWakeAt: 'I want to wake up at',
    includesFallAsleep: (m) => `Includes ${m}m to fall asleep`,
    optimalBedtime: 'Optimal Bedtime',
    nextBestBedtime: 'Next Best Bedtime',
    forDurationCycles: (d, c) => `${d} (${c} cycles)`,
    bedtimeHint: (b, w) => `Get in bed at ${b} to wake up refreshed at ${w}.`,
    lastCaffeine: (t) => `Last caffeine ${t}`,
    allBedtimes: 'All Bedtimes',
    wakeLabel: (t) => `Wake ${t}`,
    setWakeAlarmSingle: (t) => `Set ${t} Alarm`,
    setWakeAlarmMulti: (n, t) => `Set ${n} Alarms (${t})`,
    remindAt: (t) => `Remind at ${t}`,
    goNow: 'Now',
    inTime: (d) => `in ${d}`,
    agoTime: (d) => `${d} ago`,
    language: 'Language',
    heavySleeper: 'Backup Alarms',
    singleAlarm: '1 alarm',
    multiAlarmSummary: (n, g) => `${n} alarms · every ${g}m`,
    alarmsToSet: 'How many alarms to set',
    spacing: 'Time between alarms',
    minShort: (m) => `${m} min`,
    preview: 'Preview',
    sleepSettings: 'Sleep Settings',
    fallAsleepTime: 'Time to fall asleep',
    cycleLength: 'Sleep cycle length',
    alarmTone: 'Nightstand alarm tone',
    toneChimes: 'Chimes',
    tonePulse: 'Pulse',
    toneRadar: 'Radar',
    gradualFade: 'Gradual 25s fade-in',
    testSound: 'Test Alarm Sound',
    history: 'History',
    clear: 'Clear',
    noHistory: 'No sessions yet.',
    wakeLockOn: 'Screen awake',
    screenAwake: 'Screen awake',
    bgAudio: 'Background audio',
    alarmAt: (t) => `Alarm ${t}`,
    remaining: (d) => `${d} left`,
    tapToDim: 'Tap clock to dim',
    brownNoise: 'Brown Noise',
    plus10: '+10 min',
    cancel: 'Cancel',
    alarmTitle: 'Alarm',
    endOfCycle: 'End of sleep cycle',
    soundPreview: 'Sound preview',
    snooze9m: 'Snooze 9m',
    dismiss: 'Dismiss',
    toastSettingMulti: (n, t) => `Setting ${n} alarms from ${t}...`,
    toastSetProgress: (cur, tot, t) => `Set alarm ${cur}/${tot} (${t})`,
    toastOpeningClock: (t) => `Opening Clock for ${t}`,
    toastCopiedApk: (t) => `Copied ${t} · Use APK for Clock`,
    toastSavedCal: (t) => `Saved ${t} calendar alert`,
    toastSavedReminder: (t) => `Saved ${t} bedtime reminder`,
    toastShifted: (t) => `Moved to ${t}`,
    toastSnoozed: 'Snoozed 9m'
  },
  nl: {
    navSleep: 'Nu Slapen',
    navBedtime: 'Bedtijd',
    navSettings: 'Instellingen',
    toSleepPill: (m) => `${m}m inslapen`,
    alarmsShort: (n) => `${n} wekkers`,
    asleepAround: (t) => `In slaap rond ${t}`,
    latestWake: 'Uiterlijk wakker',
    latestWakeSub: 'Kies beste cyclus voor deze tijd',
    bestBefore: (t, c) => `Beste cyclus eindigt om ${t} (${c} cycli)`,
    modeSleep: 'Slapen',
    modeNap: 'Dutje',
    wakeTimes: 'Wektijden',
    napTimes: 'Dutje Wektijden',
    cyclesUnit: (m) => `${m}m cycli`,
    cycleCount: (c) => `${c} cycli`,
    napDuration: (m) => `${m}m dutje`,
    tagShort: 'Kort',
    tagBalanced: 'Balans',
    tagOptimal: 'Optimaal',
    tagFull: 'Lang',
    tagMicro: 'Micro',
    tagPower: 'Power',
    tagRefresh: 'Opfris',
    tagFullNap: '1 cyclus',
    tagBefore: (t) => `Voor ${t}`,
    setAlarmSingle: (t) => `Zet Wekker · ${t}`,
    setAlarmMulti: (n, t) => `Zet ${n} Wekkers · ${t}`,
    armNightstand: (t) => `Nachtklok · ${t}`,
    nightstandMode: 'Nachtklok',
    setInClock: 'Zet in Klok',
    calendarAlert: 'Agenda',
    wantToWakeAt: 'Ik wil wakker worden om',
    includesFallAsleep: (m) => `Inclusief ${m}m om in slaap te vallen`,
    optimalBedtime: 'Optimale Bedtijd',
    nextBestBedtime: 'Beste Volgende Bedtijd',
    forDurationCycles: (d, c) => `${d} (${c} cycli)`,
    bedtimeHint: (b, w) => `Ga om ${b} naar bed om fris wakker te worden om ${w}.`,
    lastCaffeine: (t) => `Laatste cafeïne ${t}`,
    allBedtimes: 'Alle Bedtijden',
    wakeLabel: (t) => `Wakker ${t}`,
    setWakeAlarmSingle: (t) => `Zet ${t} Wekker`,
    setWakeAlarmMulti: (n, t) => `Zet ${n} Wekkers (${t})`,
    remindAt: (t) => `Herinner om ${t}`,
    goNow: 'Nu',
    inTime: (d) => `over ${d}`,
    agoTime: (d) => `${d} geleden`,
    language: 'Taal',
    heavySleeper: 'Extra Wekkers',
    singleAlarm: '1 wekker',
    multiAlarmSummary: (n, g) => `${n} wekkers · elke ${g}m`,
    alarmsToSet: 'Aantal wekkers om te zetten',
    spacing: 'Tijd tussen wekkers',
    minShort: (m) => `${m} min`,
    preview: 'Voorbeeld',
    sleepSettings: 'Slaapinstellingen',
    fallAsleepTime: 'Inslaaptijd',
    cycleLength: 'Duur slaapcyclus',
    alarmTone: 'Nachtklok wekkergeluid',
    toneChimes: 'Klanken',
    tonePulse: 'Puls',
    toneRadar: 'Radar',
    gradualFade: 'Rustig opbouwen (25s)',
    testSound: 'Test Wekkergeluid',
    history: 'Geschiedenis',
    clear: 'Wissen',
    noHistory: 'Nog geen sessies.',
    wakeLockOn: 'Scherm actief',
    screenAwake: 'Scherm actief',
    bgAudio: 'Achtergrondaudio',
    alarmAt: (t) => `Wekker ${t}`,
    remaining: (d) => `Nog ${d}`,
    tapToDim: 'Tik op klok om te dimmen',
    brownNoise: 'Bruine Ruis',
    plus10: '+10 min',
    cancel: 'Annuleren',
    alarmTitle: 'Wekker',
    endOfCycle: 'Einde van slaapcyclus',
    soundPreview: 'Geluidstest',
    snooze9m: 'Sluimer 9m',
    dismiss: 'Stoppen',
    toastSettingMulti: (n, t) => `${n} wekkers instellen vanaf ${t}...`,
    toastSetProgress: (cur, tot, t) => `Wekker ${cur}/${tot} (${t}) gezet`,
    toastOpeningClock: (t) => `Klok openen voor ${t}`,
    toastCopiedApk: (t) => `${t} gekopieerd · Gebruik APK`,
    toastSavedCal: (t) => `Agendamelding ${t} opgeslagen`,
    toastSavedReminder: (t) => `Bedtijdmelding ${t} opgeslagen`,
    toastShifted: (t) => `Verzet naar ${t}`,
    toastSnoozed: 'Gesluimerd (9m)'
  },
  de: {
    navSleep: 'Schlafen',
    navBedtime: 'Bettzeit',
    navSettings: 'Optionen',
    toSleepPill: (m) => `${m}m Einschlafzeit`,
    alarmsShort: (n) => `${n} Wecker`,
    asleepAround: (t) => `Schläft ca. um ${t}`,
    latestWake: 'Spätestens wach',
    latestWakeSub: 'Bester Zyklus vor dieser Zeit',
    bestBefore: (t, c) => `Bester Zyklus endet um ${t} (${c} Zyklen)`,
    modeSleep: 'Schlaf',
    modeNap: 'Nickerchen',
    wakeTimes: 'Weckzeiten',
    napTimes: 'Nickerchen-Zeiten',
    cyclesUnit: (m) => `${m}m Zyklen`,
    cycleCount: (c) => `${c} Zyklen`,
    napDuration: (m) => `${m}m Pause`,
    tagShort: 'Kurz',
    tagBalanced: 'Ausgewogen',
    tagOptimal: 'Optimal',
    tagFull: 'Lang',
    tagMicro: 'Mikro',
    tagPower: 'Power',
    tagRefresh: 'Frisch',
    tagFullNap: '1 Zyklus',
    tagBefore: (t) => `Vor ${t}`,
    setAlarmSingle: (t) => `Wecker stellen · ${t}`,
    setAlarmMulti: (n, t) => `${n} Wecker stellen · ${t}`,
    armNightstand: (t) => `Nachtmodus · ${t}`,
    nightstandMode: 'Nachtmodus',
    setInClock: 'In Uhr stellen',
    calendarAlert: 'Kalender',
    wantToWakeAt: 'Ich möchte aufwachen um',
    includesFallAsleep: (m) => `Inkl. ${m}m Einschlafzeit`,
    optimalBedtime: 'Optimale Bettzeit',
    nextBestBedtime: 'Nächste beste Bettzeit',
    forDurationCycles: (d, c) => `${d} (${c} Zyklen)`,
    bedtimeHint: (b, w) => `Geh um ${b} ins Bett, um um ${w} ausgeruht aufzuwachen.`,
    lastCaffeine: (t) => `Letztes Koffein ${t}`,
    allBedtimes: 'Alle Bettzeiten',
    wakeLabel: (t) => `Wach ${t}`,
    setWakeAlarmSingle: (t) => `Wecker ${t}`,
    setWakeAlarmMulti: (n, t) => `${n} Wecker (${t})`,
    remindAt: (t) => `Erinnern ${t}`,
    goNow: 'Jetzt',
    inTime: (d) => `in ${d}`,
    agoTime: (d) => `vor ${d}`,
    language: 'Sprache',
    heavySleeper: 'Mehrere Wecker',
    singleAlarm: '1 Wecker',
    multiAlarmSummary: (n, g) => `${n} Wecker · alle ${g}m`,
    alarmsToSet: 'Anzahl der Wecker',
    spacing: 'Abstand zwischen Weckern',
    minShort: (m) => `${m} Min`,
    preview: 'Vorschau',
    sleepSettings: 'Schlafeinstellungen',
    fallAsleepTime: 'Einschlafzeit',
    cycleLength: 'Zykluslänge',
    alarmTone: 'Nachtmodus-Ton',
    toneChimes: 'Klänge',
    tonePulse: 'Puls',
    toneRadar: 'Radar',
    gradualFade: 'Sanft lauter (25s)',
    testSound: 'Weckton testen',
    history: 'Verlauf',
    clear: 'Löschen',
    noHistory: 'Noch keine Einträge.',
    wakeLockOn: 'Display aktiv',
    screenAwake: 'Display aktiv',
    bgAudio: 'Hintergrundaudio',
    alarmAt: (t) => `Wecker ${t}`,
    remaining: (d) => `Noch ${d}`,
    tapToDim: 'Zum Dimmen tippen',
    brownNoise: 'Braunes Rauschen',
    plus10: '+10 Min',
    cancel: 'Abbrechen',
    alarmTitle: 'Wecker',
    endOfCycle: 'Ende des Schlafzyklus',
    soundPreview: 'Tonvorschau',
    snooze9m: 'Schlummern 9m',
    dismiss: 'Aus',
    toastSettingMulti: (n, t) => `Stelle ${n} Wecker ab ${t}...`,
    toastSetProgress: (cur, tot, t) => `Wecker ${cur}/${tot} (${t})`,
    toastOpeningClock: (t) => `Uhr öffnen für ${t}`,
    toastCopiedApk: (t) => `${t} kopiert · APK nutzen`,
    toastSavedCal: (t) => `Kalender ${t} gespeichert`,
    toastSavedReminder: (t) => `Erinnerung ${t} gespeichert`,
    toastShifted: (t) => `Verschoben auf ${t}`,
    toastSnoozed: '9m schlummern'
  },
  fr: {
    navSleep: 'Dormir',
    navBedtime: 'Coucher',
    navSettings: 'Réglages',
    toSleepPill: (m) => `${m}m endorm.`,
    alarmsShort: (n) => `${n} alarmes`,
    asleepAround: (t) => `Endormi vers ${t}`,
    latestWake: 'Réveil max',
    latestWakeSub: 'Meilleur cycle avant cette heure',
    bestBefore: (t, c) => `Fin du cycle à ${t} (${c} cycles)`,
    modeSleep: 'Nuit',
    modeNap: 'Sieste',
    wakeTimes: 'Heures de réveil',
    napTimes: 'Réveil sieste',
    cyclesUnit: (m) => `cycles ${m}m`,
    cycleCount: (c) => `${c} cycles`,
    napDuration: (m) => `sieste ${m}m`,
    tagShort: 'Court',
    tagBalanced: 'Équilibré',
    tagOptimal: 'Optimal',
    tagFull: 'Complet',
    tagMicro: 'Micro',
    tagPower: 'Flash',
    tagRefresh: 'Repos',
    tagFullNap: '1 cycle',
    tagBefore: (t) => `Avant ${t}`,
    setAlarmSingle: (t) => `Régler l'alarme · ${t}`,
    setAlarmMulti: (n, t) => `Régler ${n} alarmes · ${t}`,
    armNightstand: (t) => `Veilleuse · ${t}`,
    nightstandMode: 'Veilleuse',
    setInClock: 'Horloge',
    calendarAlert: 'Calendrier',
    wantToWakeAt: 'Je veux me réveiller à',
    includesFallAsleep: (m) => `Inclut ${m}m pour s'endormir`,
    optimalBedtime: 'Heure de coucher idéale',
    nextBestBedtime: 'Prochain bon moment',
    forDurationCycles: (d, c) => `${d} (${c} cycles)`,
    bedtimeHint: (b, w) => `Couchez-vous à ${b} pour vous réveiller en forme à ${w}.`,
    lastCaffeine: (t) => `Dernière caféine ${t}`,
    allBedtimes: 'Heures de coucher',
    wakeLabel: (t) => `Réveil ${t}`,
    setWakeAlarmSingle: (t) => `Alarme ${t}`,
    setWakeAlarmMulti: (n, t) => `${n} alarmes (${t})`,
    remindAt: (t) => `Rappel à ${t}`,
    goNow: 'Maintenant',
    inTime: (d) => `dans ${d}`,
    agoTime: (d) => `il y a ${d}`,
    language: 'Langue',
    heavySleeper: 'Alarmes multiples',
    singleAlarm: '1 alarme',
    multiAlarmSummary: (n, g) => `${n} alarmes · toutes les ${g}m`,
    alarmsToSet: "Nombre d'alarmes",
    spacing: 'Intervalle',
    minShort: (m) => `${m} min`,
    preview: 'Aperçu',
    sleepSettings: 'Paramètres',
    fallAsleepTime: "Temps d'endormissement",
    cycleLength: 'Durée du cycle',
    alarmTone: 'Sonnerie veilleuse',
    toneChimes: 'Carillon',
    tonePulse: 'Impulsion',
    toneRadar: 'Radar',
    gradualFade: 'Volume progressif (25s)',
    testSound: 'Tester le son',
    history: 'Historique',
    clear: 'Effacer',
    noHistory: 'Aucune session.',
    wakeLockOn: 'Écran actif',
    screenAwake: 'Écran actif',
    bgAudio: 'Audio en arrière-plan',
    alarmAt: (t) => `Alarme ${t}`,
    remaining: (d) => `${d} restant`,
    tapToDim: "Appuyer pour assombrir",
    brownNoise: 'Bruit brun',
    plus10: '+10 min',
    cancel: 'Annuler',
    alarmTitle: 'Alarme',
    endOfCycle: 'Fin du cycle',
    soundPreview: 'Aperçu sonore',
    snooze9m: 'Répéter 9m',
    dismiss: 'Arrêter',
    toastSettingMulti: (n, t) => `Création de ${n} alarmes dès ${t}...`,
    toastSetProgress: (cur, tot, t) => `Alarme ${cur}/${tot} (${t})`,
    toastOpeningClock: (t) => `Ouverture Horloge (${t})`,
    toastCopiedApk: (t) => `${t} copié · APK requis`,
    toastSavedCal: (t) => `Alerte ${t} enregistrée`,
    toastSavedReminder: (t) => `Rappel ${t} enregistré`,
    toastShifted: (t) => `Décalé à ${t}`,
    toastSnoozed: 'Répétition 9m'
  },
  es: {
    navSleep: 'Dormir',
    navBedtime: 'Acostarse',
    navSettings: 'Ajustes',
    toSleepPill: (m) => `${m}m dormir`,
    alarmsShort: (n) => `${n} alarmas`,
    asleepAround: (t) => `Dormido sobre las ${t}`,
    latestWake: 'Despertar máx.',
    latestWakeSub: 'Mejor ciclo antes de esta hora',
    bestBefore: (t, c) => `Mejor ciclo termina a las ${t} (${c} ciclos)`,
    modeSleep: 'Dormir',
    modeNap: 'Siesta',
    wakeTimes: 'Horas de despertar',
    napTimes: 'Despertar siesta',
    cyclesUnit: (m) => `ciclos ${m}m`,
    cycleCount: (c) => `${c} ciclos`,
    napDuration: (m) => `siesta ${m}m`,
    tagShort: 'Corto',
    tagBalanced: 'Equilibrado',
    tagOptimal: 'Óptimo',
    tagFull: 'Completo',
    tagMicro: 'Micro',
    tagPower: 'Rápida',
    tagRefresh: 'Descanso',
    tagFullNap: '1 ciclo',
    tagBefore: (t) => `Antes ${t}`,
    setAlarmSingle: (t) => `Poner alarma · ${t}`,
    setAlarmMulti: (n, t) => `Poner ${n} alarmas · ${t}`,
    armNightstand: (t) => `Modo noche · ${t}`,
    nightstandMode: 'Modo noche',
    setInClock: 'En Reloj',
    calendarAlert: 'Calendario',
    wantToWakeAt: 'Quiero despertar a las',
    includesFallAsleep: (m) => `Incluye ${m}m para conciliar el sueño`,
    optimalBedtime: 'Hora óptima para dormir',
    nextBestBedtime: 'Siguiente mejor hora',
    forDurationCycles: (d, c) => `${d} (${c} ciclos)`,
    bedtimeHint: (b, w) => `Acuéstate a las ${b} para despertar descansado a las ${w}.`,
    lastCaffeine: (t) => `Última cafeína ${t}`,
    allBedtimes: 'Horas para dormir',
    wakeLabel: (t) => `Despertar ${t}`,
    setWakeAlarmSingle: (t) => `Alarma ${t}`,
    setWakeAlarmMulti: (n, t) => `${n} alarmas (${t})`,
    remindAt: (t) => `Recordar ${t}`,
    goNow: 'Ahora',
    inTime: (d) => `en ${d}`,
    agoTime: (d) => `hace ${d}`,
    language: 'Idioma',
    heavySleeper: 'Alarmas extra',
    singleAlarm: '1 alarma',
    multiAlarmSummary: (n, g) => `${n} alarmas · cada ${g}m`,
    alarmsToSet: 'Cantidad de alarmas',
    spacing: 'Intervalo',
    minShort: (m) => `${m} min`,
    preview: 'Vista previa',
    sleepSettings: 'Ajustes de sueño',
    fallAsleepTime: 'Tiempo para dormirse',
    cycleLength: 'Duración del ciclo',
    alarmTone: 'Tono modo noche',
    toneChimes: 'Campanas',
    tonePulse: 'Pulso',
    toneRadar: 'Radar',
    gradualFade: 'Subida gradual (25s)',
    testSound: 'Probar sonido',
    history: 'Historial',
    clear: 'Borrar',
    noHistory: 'Sin sesiones aún.',
    wakeLockOn: 'Pantalla activa',
    screenAwake: 'Pantalla activa',
    bgAudio: 'Audio en segundo plano',
    alarmAt: (t) => `Alarma ${t}`,
    remaining: (d) => `Faltan ${d}`,
    tapToDim: 'Toca el reloj para atenuar',
    brownNoise: 'Ruido marrón',
    plus10: '+10 min',
    cancel: 'Cancelar',
    alarmTitle: 'Alarma',
    endOfCycle: 'Fin del ciclo',
    soundPreview: 'Prueba de sonido',
    snooze9m: 'Posponer 9m',
    dismiss: 'Apagar',
    toastSettingMulti: (n, t) => `Creando ${n} alarmas desde ${t}...`,
    toastSetProgress: (cur, tot, t) => `Alarma ${cur}/${tot} (${t})`,
    toastOpeningClock: (t) => `Abriendo Reloj (${t})`,
    toastCopiedApk: (t) => `${t} copiado · Usa la APK`,
    toastSavedCal: (t) => `Alerta ${t} guardada`,
    toastSavedReminder: (t) => `Recordatorio ${t} guardado`,
    toastShifted: (t) => `Movido a ${t}`,
    toastSnoozed: 'Pospuesto 9m'
  }
};

export function detectLang(): Lang {
  const raw = (navigator.language || 'en').slice(0, 2).toLowerCase();
  if (raw === 'nl' || raw === 'de' || raw === 'fr' || raw === 'es') return raw;
  return 'en';
}
