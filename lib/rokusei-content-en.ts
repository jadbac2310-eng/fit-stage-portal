import type { Phase, Star } from "./rokusei";
import type { PhaseText, StarText } from "./rokusei-content";

/**
 * 星まわりの文章の英語版（2026-12-24 尚樹「英語にならない」）。
 * 日本語の lib/rokusei-content.ts と同じ決まりで書く（前向き・今日やる1つまで・大殺界は充電期・FIT STAGE の仕事に結びつける）。
 * 日本語の文を直したら、ここも同じ意味に直す。
 */

/** 運気の呼び名（日本語の「達成」などの英語） */
export const PHASE_NAME_EN: Record<Phase, string> = {
  種子: "Seed", 緑生: "Sprout", 立花: "Bloom", 健弱: "Low energy",
  達成: "Achievement", 乱気: "Turbulence", 再会: "Reunion", 財成: "Harvest",
  安定: "Stability", 陰影: "Shadow", 停止: "Standstill", 減退: "Wind-down",
};

/** 星の英語名 */
export const STAR_NAME_EN: Record<Star, string> = {
  土星: "Saturn", 金星: "Venus", 火星: "Mars", 天王星: "Uranus", 木星: "Jupiter", 水星: "Mercury",
};

export const PHASE_TEXT_EN: Record<Phase, PhaseText> = {
  種子: {
    emoji: "🌱", name: "time to start",
    summary: "The best time to start something new. Start small and keep going.",
    work: "Make new suggestions, try new menus, invite more people to trial sessions. A great time to set this month's goal.",
    customer: "Reset goals together. Ask: \"What do you want to change in the next 3 months?\"",
    self: "Don't overdo it and get hurt. Keep your form careful.",
    tips: ["Say one extra thing to each client you see today", "Get one client to book next month's session now", "Try one exercise you've wanted to try"],
    relation: "someone you grow with when you start new things together",
  },
  緑生: {
    emoji: "🌿", name: "time to grow",
    summary: "What you started grows now. Your circle widens.",
    work: "A good time to ask for referrals. Value your connections. Enter trial results the same day.",
    customer: "Praise the clients who keep coming. A simple \"How are you doing lately?\" goes a long way.",
    self: "You learn easily now. Spend just 10 minutes on something you've been curious about.",
    tips: ["Enter today's trial results today", "Ask one client once: \"Is there anyone you'd like to introduce?\"", "Spend 10 minutes learning something you're curious about"],
    relation: "someone who widens your circle",
  },
  立花: {
    emoji: "🌸", name: "time to decide",
    summary: "Your talent opens up. What you decide now lasts. Don't wait passively.",
    work: "Make the suggestion you've been holding back. Say your goal out loud.",
    customer: "Session passes and plans are easier to suggest now. Recommend them clearly.",
    self: "Stand tall and speak up. Decide how you want to present yourself.",
    tips: ["Tell someone this month's goal out loud", "Make the suggestion you've been hesitating on today", "Check your posture and smile once in the mirror"],
    relation: "someone who backs your decisions",
  },
  健弱: {
    emoji: "🍵", name: "time to rest",
    summary: "You tire more easily. Quality over quantity. Look after your body and the second half gets stronger.",
    work: "Double-check schedules and money entries. Do what you already have carefully, rather than new things.",
    customer: "Don't push clients too hard. Ask how they feel before choosing the menu.",
    self: "Sleep comes first. Stretch more.",
    tips: ["Go to bed early today", "Check tomorrow's booking times once more", "Stretch 5 minutes longer"],
    relation: "someone to take it easy with, without pushing",
  },
  達成: {
    emoji: "🏆", name: "time to go for it",
    summary: "The strongest period in 12 years. Effort turns into results. Don't let it slip.",
    work: "Make your most important suggestion now. Book a trial session this week.",
    customer: "Celebrate goals together. Set the next goal on the spot.",
    self: "Give it everything. A day to aim for a personal best.",
    tips: ["Make the request that's hardest to ask, today", "Book one trial session this week", "Go for one personal best"],
    relation: "someone you can achieve big results with",
  },
  乱気: {
    emoji: "🌪️", name: "time to keep your pace",
    summary: "Feelings swing and small slips happen more easily. Protect the basics and you'll be strong.",
    work: "Focus on existing clients over new ones. Check twice. Reread before you send.",
    customer: "Choose your words carefully. Listen more than usual.",
    self: "Rest. If you feel angry, take three deep breaths.",
    tips: ["Reread every message once before sending", "If something annoys you, take three deep breaths", "Make today a defensive day and do the basics carefully"],
    relation: "someone to treat gently, choosing your words",
  },
  再会: {
    emoji: "🤝", name: "time to reconnect",
    summary: "Old connections come back. Reaching out tends to bring good things.",
    work: "Contact clients who haven't come in a while. Try again with a suggestion that was turned down before.",
    customer: "Reach out to people you haven't seen for a while. \"Let's train together again\" lands well.",
    self: "Contact a mentor or old friend. Relearning something is a good idea too.",
    tips: ["Send one message to a client who hasn't come in a while", "Retry a turned-down suggestion in a different way", "Contact someone who helped you in the past"],
    relation: "someone who comes back, connected by old ties",
  },
  財成: {
    emoji: "💰", name: "time to harvest",
    summary: "Harvest time. The numbers grow. Don't worry about small mistakes, keep moving.",
    work: "Bring up renewals and session passes. Look at this month's numbers and go for one more.",
    customer: "Talk to clients with few sessions left. Show the value of continuing with numbers.",
    self: "Count and record your results. Give yourself credit for what you've done.",
    tips: ["Talk to a client with few sessions left on their pass", "Check this month's numbers and go for one more", "Write down three things you did well this week"],
    relation: "someone who brings more rewards when you're together",
  },
  安定: {
    emoji: "⚓", name: "time to build reserves",
    summary: "A calm period. Preparing for the next 3 years pays off later.",
    work: "Build systems, handovers, written procedures. Certifications and relearning.",
    customer: "Make the habit stick. Suggest a fixed day and time.",
    self: "Saving, recovering your energy, learning. Steady progress over flash.",
    tips: ["Write down one of your procedures", "Tidy up your client notes", "Decide one thing you want to learn"],
    relation: "someone you can stay with calmly for a long time",
  },
  陰影: {
    emoji: "🌙", name: "time to review",
    summary: "Focus on your footing rather than big bets. Going back to basics makes the next spring bigger.",
    work: "Be careful with contracts and money. Keep every promise. Teach the basic exercises carefully.",
    customer: "Value your current clients most. Satisfaction over new sign-ups.",
    self: "Handle relationships with care. Let big decisions wait until spring.",
    tips: ["Keep every promise you made today", "Teach the basic exercises more carefully than usual", "Put big decisions on hold today"],
    relation: "someone to treat carefully, keeping your promises",
  },
  停止: {
    emoji: "❄️", name: "time to recharge",
    summary: "Results come slowly now. Protect, learn, and build your body. Preparation for the next spring.",
    work: "Run things steadily. Raise the satisfaction of clients who keep coming. Don't book an overloaded schedule.",
    customer: "Follow up with people who might drift away. Say \"thank you\" out loud.",
    self: "Rest, learn, train. A time to build your own body.",
    tips: ["Say \"thank you\" to a client who keeps coming", "Don't book an overloaded schedule", "Do one workout of your own"],
    relation: "someone to support without rushing",
  },
  減退: {
    emoji: "🍂", name: "time to prepare",
    summary: "The end of winter, just before spring. Prepare and tidy up, and you can move fast in spring.",
    work: "Save big things for spring. Write down next month's plan on paper. Tidy up.",
    customer: "Focus on keeping clients coming. Don't force expansion.",
    self: "Look after your health and be prepared. Make a day to go home early.",
    tips: ["Write next month's plan on paper", "Finish one tidy-up task", "Go home early today"],
    relation: "someone to support slowly and move with in spring",
  },
};

export const STAR_TEXT_EN: Record<Star, StarText> = {
  土星: {
    catch: "The hard worker who stays true",
    traits: "Sincere and keeps promises. Has the focus to dig deep into one thing.",
    work: "Good at building clients' trust step by step. Careful records and form are your strengths.",
    lead: "A leader whose integrity sets the team's standard. The more promises you keep, the more weight your words carry.",
    plus: "Strictness can show in your words. Soften one phrase and your sincerity comes through as it is.",
    minus: "You can be cautious and reserved. Just one word from you first helps trust grow faster.",
  },
  金星: {
    catch: "The free spirit who lights up the room",
    traits: "Bright and quick to move. Sensitive to trends and well liked.",
    work: "Strong at first impressions in trial sessions and at creating referrals. Good at setting the mood.",
    lead: "A leader who brightens the mood and draws people in. Stand at the front, and leave the details to systems and people.",
    plus: "Your curiosity spreads wide and unfinished things pile up. Finish today's one thing before the next.",
    minus: "Being relaxed can look careless. Just keeping to time raises how people see you a lot.",
  },
  火星: {
    catch: "The runner who follows their own path",
    traits: "Not swayed by others. Sees decisions through. Once they trust someone, it's for life.",
    work: "Good at building long-term regular clients. Going deeper into your specialty makes you strong.",
    lead: "A leader who leads by example. Keeps the direction steady and works closely with a few trusted people.",
    plus: "Your uniqueness is your charm. Just remember to smile first so you don't seem cold when meeting people.",
    minus: "Caution can come first. Step a little closer and others will open up too.",
  },
  天王星: {
    catch: "The warm-hearted romantic",
    traits: "A strong capacity to like people, and very likable. Puts others at ease.",
    work: "Good at being there for clients. You create a feeling of \"I want to come back\".",
    lead: "A leader who connects people through warmth. Protect money and boundaries with systems.",
    plus: "Sociable and relied on. Don't let being relied on push yourself to the back.",
    minus: "Easily swayed by feelings. Protect your money and time with systems.",
  },
  木星: {
    catch: "The one who builds things up",
    traits: "Serious and persistent, reads ahead and prepares. Skill and trust grow year by year. Time is on your side.",
    work: "Reads ahead, makes plans, and builds steadily on what you decide. Strong with numbers and records, and can build systems that last.",
    lead: "A leader who leads with trust rather than flash. People follow because \"what this person says is never off\". Your foresight protects the team.",
    plus: "A strong sense of justice can make your words sharp. Acknowledge the other person's way once before you speak.",
    minus: "Modest, and your efforts can go unnoticed. Say what you've done and it will be rewarded.",
  },
  水星: {
    catch: "The cool strategist",
    traits: "Calm with good judgment. Reads ahead and acts. Good with money.",
    work: "Good at building sales numbers and structuring proposals. You win with preparation.",
    lead: "A leader who wins by planning ahead. Your calm is reassuring. The more you put thanks into words, the more people stay.",
    plus: "Independent and can seem cool. Saying \"thank you\" and \"sorry\" out loud changes how you come across.",
    minus: "There's passion behind the cool. Persistent once you commit. Wait for the other person's timing so you don't seem pushy.",
  },
};

/** 殺界の表示名（英語） */
export function phaseBadgeEn(phase: Phase): string | null {
  if (phase === "陰影" || phase === "停止" || phase === "減退") return "Recharge period";
  if (phase === "乱気") return "Steady-pace period";
  if (phase === "健弱") return "Rest period";
  return null;
}
