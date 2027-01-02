/**
 * 保存などのサーバーの処理から返るエラーの文の英語（2026-12-17 尚樹「英語のエラー、やっといて」）。
 *
 * ポータルを英語にしている人（サムたちトレーナー）には、ここで英語に置きかえて返す（`lib/run-action.ts`）。
 * 日本語の文はそれぞれの actions.ts に書いたまま（日本語を直すときは、ここの左側も同じに直す）。
 * 辞書に無い文は、英語の決まり文句のうしろに日本語をそのまま添える（意味が消えないように）。
 * 計算だけのファイル（画面からも読める）。
 */

const EXACT: Record<string, string> = {
  // ログイン・権限
  "ログインが必要です": "Please log in.",
  "ログインし直してください": "Please log in again.",
  "設定を始められませんでした。時間をおいて、もう一度お試しください": "Couldn't start the setup. Please try again in a little while.",
  "6桁の数字を入れてください": "Please enter the 6-digit code.",
  "数字が合いませんでした。数字は30秒ごとに変わります。アプリに今出ている数字を入れてください": "That code didn't match. It changes every 30 seconds, so please enter the one showing in the app now.",
  "回数券を足せるのは、あいみさんと管理者だけです。": "Only Aimi and admins can add session passes.",
  "メニューと回数をボタンで選んでください。表に無い回数券は、管理者に追加を頼んでください。": "Please choose the menu and the number of sessions with the buttons. For any other pass, ask an admin.",
  "見るだけの権限です（直せるのは、サム・野口・管理者です）": "View only. Sam, Aimi and admins can make changes here.",
  "見るだけの権限です（登録できるのは、サム・野口・管理者です）": "View only. Sam, Aimi and admins can add clients here.",
  "お客さまの行だけ登録できます": "Only client rows can be added as clients.",
  "この方は、もう体験予約済みか入会済みです（体験レッスンの画面で確かめてください）": "This person already has a trial booked or has joined. Please check the trial lessons page.",
  "管理者のみ操作できます": "Only an admin can do this.",
  // 領収書（2026-12-22）
  "入金の記録が見つかりません。画面を読み込み直してください": "Payment record not found. Please reload the page.",
  "金額が0円の入金には、領収書は出せません": "No receipt for a payment of ¥0.",
  "金額が0円の請求書には、領収書は出せません": "No receipt for an invoice of ¥0.",
  "領収書を作れるのは、管理者と野口さんです": "Only admins and Aimi can make receipts.",
  "キャンセルした回には、領収書は出せません": "A receipt can't be issued for a cancelled session.",
  "FCT のお客さまの回は、FCT からお金が入るため領収書は出せません": "No receipt for FCT clients: FCT pays for these sessions.",
  "回数券・月額の回は、1回ごとの領収書は出せません（お支払いは購入のときです）": "No per-session receipt for pass or monthly sessions (they paid when buying).",
  "無料の回には、領収書は出せません": "A receipt can't be issued for a free session.",
  "パラメータが不正です": "Invalid request.",
  "顧客が見つかりません": "Client not found.",
  "レッスンが見つかりません。画面を読み込み直してください": "Lesson not found. Please reload the page.",
  "獲得者・お客さま担当を決められるのは代表だけです": "Only the owner can set the acquirer and client manager.",
  "始める月を選んでください": "Please choose the starting month.",
  "契約管理を使えるのは代表だけです": "Only the owner can use contract management.",
  "だれの契約書かを選んでください": "Choose whose contract this is.",
  "署名前か署名ずみかを選んでください": "Choose whether the contract is signed or not.",
  "PDF を選んでください": "Choose a PDF file.",
  "PDF が大きすぎます（20MBまで）": "The PDF is too large (up to 20 MB).",
  "PDF のファイルを選んでください": "Please choose a PDF file.",
  "保管場所がまだありません（SQL の反映待ち）": "The storage is not set up yet (waiting for the SQL).",
  "消せませんでした": "Could not delete.",
  "開けませんでした": "Could not open the file.",
  "契約の状態を選んでください": "Please choose the contract status.",
  "日付の形が正しくありません": "The date format is not valid.",
  "保存できませんでした": "Could not save.",
  "担当者が見つかりません": "Team member not found.",
  "連絡先を直す権限がありません": "You don't have permission to edit contact details.",
  "LINE は、ID（半角の英数字）か、LINE の友だち追加のリンクを入れてください": "For LINE, enter an ID (letters and numbers) or a LINE add-friend link.",
  "電話番号のけたが足りません": "That phone number looks too short.",
  "連絡先を保存できませんでした。時間をおいて、もう一度お試しください": "Could not save the contact details. Please try again in a little while.",
  "この人のエリア・時間帯を直す権限がありません": "You don't have permission to edit this person's areas and hours.",
  "エリア・時間帯を保存できませんでした。時間をおいて、もう一度お試しください": "Couldn't save the areas and hours. Please try again in a moment.",
  "権限がありません（管理者のみ実行できます）": "You don't have permission (admins only).",
  "代表・管理者だけが操作できます": "Only the owner or an admin can do this.",
  "完了にできるのは担当者本人のみです": "Only the assigned trainer can mark this as done.",
  "変更できるのは担当者本人または管理者のみです": "Only the assigned trainer or an admin can change this.",
  "変更できるのは担当トレーナー・担当営業または管理者のみです": "Only the trainer, the sales person in charge, or an admin can change this.",
  "契約結果を記録できるのは担当トレーナー・担当営業または管理者のみです": "Only the trainer, the sales person in charge, or an admin can record the result.",
  "記録を書けるのは、担当トレーナーか追加した本人、管理者だけです": "Only the trainer, the person who added it, or an admin can write the record.",
  "引き継ぎを書けるのは、担当トレーナー・担当営業・予約を入れた人、管理者だけです": "Only the trainer, the sales person, the person who booked it, or an admin can write the trial record.",
  "自分が書いた記録だけ削除できます": "You can only delete records you wrote.",
  "この予定を編集できるのは、本人・予定を入れた人・管理者のみです": "Only the person, whoever added this event, or an admin can edit it.",
  "この予定を削除できるのは、本人・予定を入れた人・管理者のみです": "Only the person, whoever added this event, or an admin can delete it.",
  "このレッスンを編集できるのは追加した本人または管理者のみです": "Only the person who added this lesson or an admin can edit it.",
  "会社のやることの担当にできるのは、代表と管理者だけです": "Only the owner and admins can be assigned to company to-dos.",
  "送れるのは担当トレーナー・担当営業または管理者のみです": "Only the trainer, the sales person in charge, or an admin can send this.",

  // 見つからない
  "体験レッスンが見つかりません": "Trial lesson not found.",
  "レッスンが見つかりません": "Lesson not found.",
  "対象が見つかりません": "Not found.",
  "予定が見つかりません": "Event not found.",
  "業務が見つかりません": "Task not found.",
  "見つかりません。画面を読み込み直してください": "Not found. Please reload the page.",
  "ホテルが見つかりません。画面を読み込み直してください": "Hotel not found. Please reload the page.",
  "店舗が見つかりません。画面を読み込み直してください": "Store not found. Please reload the page.",
  "やることが見つかりません。画面を読み込み直してください": "To-do not found. Please reload the page.",
  "予定を入れる人が見つかりません": "Couldn't find the person for this event.",
  "同意の記録が見つかりません": "Consent record not found.",
  "同意の記録が見つかりません（もう消されているかもしれません）": "Consent record not found (it may have been deleted).",
  "この体験には2人目が登録されていません": "No second person is registered for this trial.",

  // 入力
  "内容を入力してください": "Please enter the details.",
  "内容を入れてください": "Please enter the details.",
  "タイトルを入力してください": "Please enter a title.",
  "コースを選択してください": "Please choose a course.",
  "顧客を選択してください": "Please choose a client.",
  "担当者を選んでください": "Please choose a staff member.",
  "担当者と顧客を選択してください": "Please choose a trainer and a client.",
  "会場を選択してください": "Please choose a venue.",
  "開始日を入力してください": "Please enter a start date.",
  "日付を入力してください": "Please enter a date.",
  "日時を入力してください": "Please enter the date and time.",
  "日時を入れてください": "Please enter the date and time.",
  "開始・終了の日時を入力してください": "Please enter the start and end date and time.",
  "終了日は開始日より後にしてください": "The end date must be after the start date.",
  "日時の形が正しくありません": "The date and time format is not correct.",
  "時刻の形式が正しくありません": "The time format is not correct.",
  "期限の形式が正しくありません": "The due date format is not correct.",
  "必須項目が未入力です": "Please fill in the required fields.",
  "状況の値が正しくありません": "The status value is not valid.",
  "種類の値が正しくありません": "The type value is not valid.",
  "優先度の値が正しくありません": "The priority value is not valid.",
  "ジャンルの値が正しくありません": "The category value is not valid.",
  "仕分けの種類が正しくありません": "The category is not valid.",
  "項目名を入力してください": "Please enter an item name.",
  "金額を入力してください": "Please enter an amount.",
  "料金を入力してください": "Please enter a price.",
  "金額は1円以上の整数で入れてください": "Please enter a whole number of 1 yen or more.",
  "金額は0以上の数字で入力してください": "Please enter an amount of 0 or more.",
  "いただいた金額は0以上の数字で入力してください": "Please enter the amount received (0 or more).",
  "外注費は0以上の数字で入力してください": "Please enter the outsourcing cost (0 or more).",
  "訪問の日付と時刻を入れてください": "Please enter the visit date and time.",
  "名前を入れてください": "Please enter a name.",
  "同じメールアドレスの人がもう一覧にいます": "Someone with this email address is already on the list.",
  "お名前を入れてください": "Please enter a name.",
  "お名前が空です": "The name is empty.",
  "氏名を入力してください": "Please enter a full name.",
  "電話番号かメールのどちらかを入れてください": "Please enter a phone number or an email address.",
  "メールの形を確かめてください": "Please check the email address.",
  "メールアドレスの形が正しくありません": "The email address is not valid.",
  "宛先のメールアドレスを確認してください": "Please check the recipient's email address.",
  "件名が空です": "The subject is empty.",
  "本文が空です": "The message is empty.",
  "本文の「場所」がまだ空です": "The \"place\" in the message is still empty.",
  "ホテル名を入力してください": "Please enter the hotel name.",
  "公式サイトは https:// から入力してください": "The website must start with https://",
  "やることを入力してください": "Please enter a to-do.",
  "対象月を選んでください": "Please choose a month.",
  "パスワードは6文字以上で入力してください": "The password must be at least 6 characters.",
  "パスワードを入力してください": "Please enter a password.",
  "パスワードは8文字以上にしてください": "The password must be at least 8 characters.",
  "数字だけのパスワードは使えません。英字も入れてください": "A password of numbers only cannot be used. Please add letters.",
  "もうパスワードは決まっています。画面を読み込み直してください": "Your password is already set. Please reload the page.",
  "パスワードを決められませんでした。時間をおいて、もう一度お試しください": "Couldn't set the password. Please try again later.",
  "同じ文字だけのパスワードは使えません": "A password made of one repeated character cannot be used.",
  "メールアドレスの一部を含むパスワードは使えません": "The password must not contain part of your email address.",
  "推測されやすいパスワードは使えません": "This password is too easy to guess.",
  "今のパスワードが正しくありません": "Your current password is not correct.",
  "新しいパスワードが一致しません": "The new passwords do not match.",
  "今のパスワードと同じです": "The new password is the same as the current one.",
  "生年月日の形が違います": "The date of birth format is not correct.",
  "月の上限は 0〜200 ドルで入れてください": "Please enter a monthly limit between $0 and $200.",
  "作成できる日時は最大200件です。繰り返しの終了日を見直してください。": "You can create up to 200 dates at once. Please check the end date of the repeat.",
  "一度に作成できるレッスンは最大200件です。繰り返しの終了日を見直してください。": "You can create up to 200 lessons at once. Please check the end date of the repeat.",

  // 重複
  "同じ名前のホテルがすでにあります": "A hotel with the same name already exists.",
  "同じやることがすでにあります": "The same to-do already exists.",
  "同じメールアドレスの応募者がもう一覧にいます": "An applicant with the same email is already on the list.",

  // 状態
  "この記録は、フォームから届いたものです（顧客・体験は送信のときにできています）": "This record came from a form (the client and trial were created when it was sent).",
  "この記録は、もう顧客とつながっています（体験レッスンの画面で確かめてください）": "This record is already linked to a client (check the trial lessons page).",
  "この記録は、もう顧客とつながっています": "This record is already linked to a client.",
  "体験が見つかりません。画面を読み込み直してください": "Trial not found. Please reload the page.",
  "体験の顧客が見つかりません": "The client for this trial was not found.",
  "顧客を登録できませんでした。時間をおいて試すか、管理者に連絡してください": "Couldn't register the client. Please try again later or contact an admin.",
  "月が分かりませんでした": "Couldn't read the month.",
  "その月は見られません": "That month isn't available.",
  "読み込めませんでした。もう一度押してください": "Couldn't load. Please try again.",
  "回数券が見つかりません": "Session pass not found.",

  // 準備がまだ（管理者向け）
  "データベースの準備がまだです（SQL を実行してください）": "The database isn't ready yet (ask an admin to run the SQL).",
  "表がまだありません（SQL の反映待ち）": "The table doesn't exist yet (waiting for the SQL to be applied).",
  "自分のやることを入れる準備がまだです（代表にSQLの反映を頼んでください）": "Personal to-dos aren't ready yet (ask the owner to apply the SQL).",
  "データベースの準備がまだです（20261123000001_trial_pair_customer.sql を流してください）": "The database isn't ready yet (ask an admin to apply the SQL for the second person).",
  "データベースの準備がまだです（20261115000001_trial_handover_note.sql を流してください）": "The database isn't ready yet (ask an admin to apply the SQL for trial records).",
  "Gmail の送信設定がまだありません（Vercel に STORE_GMAIL_USER と STORE_GMAIL_APP_PASSWORD を入れてください）": "Gmail sending isn't set up yet (ask an admin).",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^処理に失敗しました。時間をおいて試すか、管理者に連絡してください(?:（コード: (.+)）)?$/,
    (m) => `Something went wrong. Please try again later or contact an admin.${m[1] ? ` (code: ${m[1]})` : ""}`],
  [/^回数券の残数が足りません（残り(\d+)回・必要(\d+)回）。/,
    (m) => `Not enough sessions left on the pass (${m[1]} left, ${m[2]} needed). Add fewer lessons or add a new pass.`],
  [/^(.+)の形式が正しくありません$/, (m) => `The format of "${m[1]}" is not correct.`],
  [/^期間が重複しています（既存プラン: (.+)）$/, (m) => `The period overlaps with an existing plan (${m[1].replace("現在", "now")}).`],
  [/^ログイン用アカウントの作成に失敗しました: ([\s\S]*)$/, (m) => `Couldn't create the login account: ${m[1]}`],
  [/^ログイン用アカウントの更新に失敗しました: ([\s\S]*)$/, (m) => `Couldn't update the login account: ${m[1]}`],
  [/^(?:ついさっき|(\d+)分前に)このお客様へ確定メールを送っています。もう一度送りますか？$/,
    (m) => `You sent the confirmation email to this client ${m[1] ? `${m[1]} min ago` : "just now"}. Send it again?`],
];

/** 日本語のエラーの文を英語にする。分からない文は、決まり文句のうしろに日本語を添える。 */
export function toEnglishError(ja: string): string {
  const text = (ja ?? "").trim();
  if (!text) return text;
  if (EXACT[text]) return EXACT[text];
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  // かな・漢字が無ければ、もう英語（Supabase の英語のエラーなど）
  if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) return text;
  return `Couldn't complete this. (${text})`;
}
