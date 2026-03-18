import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { Bot, webhookCallback } from "https://deno.land/x/grammy@v1.21.1/mod.ts"

const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN")
if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN is not set")

const bot = new Bot(botToken)

const TOPICS: { name: string; emoji: string }[] = [
  { name: "Задачи",        emoji: "✅" },
  { name: "Материалы",     emoji: "📁" },
  { name: "Обсуждения",    emoji: "💬" },
  { name: "Превью",        emoji: "👀" },
  { name: "Preproduction", emoji: "🎬" },
  { name: "Референсы",     emoji: "📺" },
  { name: "Archive",       emoji: "🗳" },
]

async function isAdmin(chatId: number, userId: number): Promise<boolean> {
  try {
    const member = await bot.api.getChatMember(chatId, userId)
    return ["creator", "administrator"].includes(member.status)
  } catch (e) {
    console.error("isAdmin error:", e)
    return false
  }
}

async function getEmojiId(emoji: string): Promise<string | undefined> {
  try {
    const stickers = await bot.api.getForumTopicIconStickers()
    return stickers.find(s => s.emoji === emoji)?.custom_emoji_id
  } catch {
    return undefined
  }
}

bot.command("start", (ctx) => {
  return ctx.reply(
    "👋 Привет!\n\n" +
    "/create_topics — создать топики форума (только для админов)\n" +
    "/get_topic_id — узнать ID текущего топика",
    { message_thread_id: ctx.message?.message_thread_id }
  )
})

bot.command("get_topic_id", (ctx) => {
  const tid = ctx.message?.message_thread_id
  return ctx.reply(
    tid
      ? `Топик ID: ${tid}\nChat ID: ${ctx.chat.id}`
      : "Команда должна быть вызвана внутри топика форума.",
    { message_thread_id: tid }
  )
})

bot.command("create_topics", async (ctx) => {
  const chatId = ctx.chat?.id
  const userId = ctx.from?.id
  const tid = ctx.message?.message_thread_id

  if (!chatId || !userId) {
    return ctx.reply("Ошибка: не удалось определить чат или пользователя.", { message_thread_id: tid })
  }

  if (!(await isAdmin(chatId, userId))) {
    return ctx.reply("⛔️ Команда доступна только администраторам.", { message_thread_id: tid })
  }

  const created: string[] = []
  const failed: string[] = []

  for (const topic of TOPICS) {
    try {
      const emojiId = await getEmojiId(topic.emoji)
      await bot.api.createForumTopic(chatId, topic.name, {
        ...(emojiId ? { icon_custom_emoji_id: emojiId } : {})
      })
      created.push(topic.name)
    } catch (e) {
      console.error(`Ошибка создания топика "${topic.name}":`, e)
      failed.push(topic.name)
    }
  }

  let reply = `✅ Создано топиков: ${created.length}/${TOPICS.length}`
  if (failed.length) reply += `\n❌ Не удалось создать: ${failed.join(", ")}`

  return ctx.reply(reply, { message_thread_id: tid })
})

// Webhook handler
const handleUpdate = webhookCallback(bot, "std/http")

serve(async (req) => {
  try {
    const url = new URL(req.url)
    if (req.method === "POST" && url.pathname.slice(1) === "telegram-webhook") {
      return await handleUpdate(req)
    }
    return new Response("OK", { status: 200 })
  } catch (err) {
    console.error("Webhook error:", err)
    return new Response("Internal Server Error", { status: 500 })
  }
}, { hostname: "0.0.0.0", port: 8000 })