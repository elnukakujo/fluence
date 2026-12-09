import type Exercise from "@/interface/features/Exercise";

/** Anonymised shapes of real exercises (survey of 2026-12-09): the content every runner and RichText must survive.
 *  One or more per kind; the awkward ones are named for what is awkward about them. */
const base = { audio_files: [], image_files: [], related_vocabulary: [], related_grammar: [], related_characters: [], related_calligraphy: [] };
const ex = (id: string, exercise_type: string, o: Record<string, unknown>) => ({ ...base, id, exercise_type, question: "", answer: "", text_support: "", ...o }) as unknown as Exercise;

export const dialogueTranslate = ex("ex_dlg", "translate", {
    question: "- Bonjour, te reposes-tu demain?\n- Non, demain est mercredi. Je travaille le mercredi matin, et toi?\n- Je ne travaille pas le mercredi.",
    answer: "你好，你明天休息吗？\n不休息，明天是星期三。我星期三早上工作，你呢？\n我星期三不工作。",
});
export const hardWrappedPassage = ex("ex_wrap", "answering", {
    question: "他说中文说得怎么样？", answer: "他说中文说得很好。",
    text_support: "你好。我是日本人。\n\n我没有去过中国，可是我说中文说得很好，\n可是我不太喜欢买东西。\n\n我的朋友都是好人。",
});
export const whitespaceSupport = ex("ex_ws", "answering", { question: "Comptabilisez les objets.\n", answer: "1.有三个人\n2.有四本书", text_support: "\n" });
export const essayBullets = ex("ex_es", "essay", { question: "Vous vous présenterez en détaillant :\n- Votre nom\n- Votre prénom\n- Votre nationalité", answer: "我叫（prénom）" });
export const literalBackslashN = ex("ex_bs", "select_in_the_blank", {
    question: "王芳__买一个新杯子。\\n 昨天你__没来我家吃饭？",
    content: { segments: ["王芳", "买一个新杯子。\\n 昨天你", "没来我家吃饭？"], blanks: [{ answer: "要" }, { answer: "为什么" }] },
});
export const nineSentenceSelect = ex("ex_9", "select_in_the_blank", {
    question: "x",
    content: {
        segments: ["- ”你怎么去工作？“\n“我", "自行车去工作。“\n\n- 我不喜欢走路，我", "喜欢骑自行车。\n\n- 我", "天走路去工作。\n\n- 今天的会议(réunion)几点", "？"],
        blanks: [{ answer: "骑" }, { answer: "比较" }, { answer: "每" }, { answer: "开始" }],
    },
});
export const germanArticleBlank = ex("ex_de", "type_in_the_blank", {
    question: "Begrüßung: 1. Hallo! 2. __ 3. __ 4. __",
    text_support: "Eine neue Studie vom Institut Spectra zeigt: Der beliebteste Gruß in Österreich ist Hallo. ".repeat(4),
    content: { segments: ["Begrüßung: 1. Hallo! 2. ", " 3. ", " 4. ", ""], blanks: [{ answer: "Grüß Gott" }, { answer: "Servus" }, { answer: "Guten Tag" }] },
});
export const longGermanWordBlank = ex("ex_long", "type_in_the_blank", {
    content: { segments: ["Der ", " wohnt im ", "."], blanks: [{ answer: "Donaudampfschifffahrtsgesellschaftskapitän" }, { answer: "Haus" }] },
});
export const japaneseSixBlanks = ex("ex_ja6", "type_in_the_blank", {
    content: { segments: ["メアリーさんは日本の歌が", "。 メアリーさんはバイオリンが", "。"], blanks: [{ answer: "歌えます" }, { answer: "弾けます" }] },
});
export const reading6 = ex("ex_rd", "reading", {
    question: "Read the dialogue.", answer: "ああ、すごいアパートだなあ。\nこのアパートは大家さんのですよ。",
    content: { speakers: [{ id: "s1", name: "私" }, { id: "s2", name: "おじさん" }], lines: Array.from({ length: 6 }, (_, i) => ({ speakerId: i % 2 ? "s2" : "s1", text: "ああ、すごいアパートだなあ。", translation: "Ah, what a great apartment!", audioIndex: null })) },
});
export const conversation3 = ex("ex_cv", "conversation", {
    question: JSON.stringify({ speakers: [{ id: "a", name: "A", isUser: false }, { id: "b", name: "B", isUser: true }], lines: [{ speakerId: "a", text: "Hallo! Wie heißt du?", audioIndex: null }, { speakerId: "b", text: "Ich bin Bruno.", audioIndex: null }, { speakerId: "a", text: "Woher kommst du?", audioIndex: null }] }),
    answer: JSON.stringify({ speakers: [{ id: "b", name: "B", isUser: true }], lines: [{ speakerId: "b", text: "Ich bin Bruno.", audioIndex: null }] }),
});
export const matching10 = ex("ex_m10", "matching", {
    question: "Matching exercise",
    content: { pairs: Array.from({ length: 10 }, (_, i) => [`这个小猫很漂亮。她多大了？${i}`, `三岁多。${i}`]) },
});
export const organizeCjk = ex("ex_org", "organize", {
    question: "你__吃__过__春卷儿__吗？", answer: "你吃过春卷儿吗？",
    content: { items: ["你", "吃", "过", "春卷儿", "吗？"], answer_order: [0, 1, 2, 3, 4] },
});
export const quizzJa = ex("ex_qz", "quizz", {
    question: "Choose the correct answer to: どうして チョコレート を あげましたか。", answer: "ご主人 に あげたかった からです。",
    content: { options: ["ご主人 に あげたかった からです。", "ご主人 に あげた がほしい です。", "ご主人 に あげる かもしれません。"], correct: [0] },
});
export const trueFalseLong = ex("ex_tf", "true_false", {
    question: "Choisis si l'hypothèse ci-dessous est vraie ou fausse:\n\n她喜欢在家看电影，也喜欢睡觉。", answer: "false",
    content: { statement: "Choisis si l'hypothèse ci-dessous est vraie ou fausse:\n\n她喜欢在家看电影，也喜欢睡觉。", answer: false },
});
export const dictation = ex("ex_dc", "dictation", { question: "Listen and write.", answer: "我明天出去。", content: { lines: [{ text: "我明天出去。", audioIndex: null }] } });
export const speaking = ex("ex_sp", "speaking", { question: "あの背が高い人が私の弁護士です。", answer: "あの背が高い人が私の弁護士です。", text_support: "That tall person is my lawyer." });

export const everyKind: Exercise[] = [dialogueTranslate, hardWrappedPassage, essayBullets, nineSentenceSelect, germanArticleBlank, reading6, conversation3, matching10, organizeCjk, quizzJa, trueFalseLong, dictation, speaking];
