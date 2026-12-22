import { Document, Page, View, Text, StyleSheet, Font } from "@react-pdf/renderer";

// 請求書（lib/invoice-pdf.tsx）と同じ日本語フォント
Font.register({
  family: "NotoSansJP",
  fonts: [
    { src: "https://cdn.jsdelivr.net/npm/@expo-google-fonts/noto-sans-jp/NotoSansJP_400Regular.ttf", fontWeight: "normal" },
    { src: "https://cdn.jsdelivr.net/npm/@expo-google-fonts/noto-sans-jp/NotoSansJP_700Bold.ttf", fontWeight: "bold" },
  ],
});

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

const C = { ink: "#2b2927", sub: "#555555", line: "#cfcfcf", faint: "#f7f7f7", gold: "#C9A84C" };

const s = StyleSheet.create({
  page: { fontFamily: "NotoSansJP", fontSize: 10, color: C.ink, paddingTop: 56, paddingBottom: 48, paddingHorizontal: 56, lineHeight: 1.5 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 6 },
  title: { fontSize: 24, fontWeight: "bold", letterSpacing: 10, lineHeight: 1 },
  meta: { fontSize: 9.5, textAlign: "right" },
  toRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 22 },
  toName: { width: 270, borderBottomWidth: 1, borderBottomColor: C.ink, fontSize: 14, paddingBottom: 3, minHeight: 24 },
  toSuffix: { fontSize: 13, marginLeft: 8 },
  amountBox: { flexDirection: "row", alignItems: "center", marginTop: 22, borderTopWidth: 2, borderBottomWidth: 2, borderColor: C.ink, paddingVertical: 10, paddingHorizontal: 14 },
  amountLabel: { fontSize: 11, width: 80 },
  amountValue: { fontSize: 24, fontWeight: "bold", lineHeight: 1 },
  amountTax: { fontSize: 10, marginLeft: 8, lineHeight: 1 },
  tad: { marginTop: 12, fontSize: 10.5 },
  tad2: { marginTop: 2, fontSize: 10.5 },
  method: { marginTop: 4, fontSize: 10.5 },
  table: { marginTop: 20, borderWidth: 1, borderColor: C.line },
  tr: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line },
  th: { backgroundColor: C.faint, fontWeight: "bold" },
  cLabel: { width: "58%", padding: 7, borderRightWidth: 1, borderRightColor: C.line },
  cDate: { width: "22%", padding: 7, borderRightWidth: 1, borderRightColor: C.line },
  cAmount: { width: "20%", padding: 7, textAlign: "right" },
  cSumLabel: { width: "80%", padding: 7, borderRightWidth: 1, borderRightColor: C.line, backgroundColor: "#fafafa" },
  cSumAmount: { width: "20%", padding: 7, textAlign: "right", backgroundColor: "#fafafa" },
  note: { marginTop: 8, fontSize: 8.5, color: C.sub },
  issuer: { marginTop: 30, marginLeft: "auto", width: 240, borderLeftWidth: 3, borderLeftColor: C.gold, paddingLeft: 10 },
  issuerName: { fontSize: 13, fontWeight: "bold", letterSpacing: 1 },
  issuerLine: { fontSize: 9 },
});

export interface ReceiptPdfData {
  number: string;
  issuedLabel: string;
  to: string;
  suffix: string;
  amount: number;
  purpose: string;
  method: string;
  serviceDateLabel: string;
  tax: { rate: number; net: number; tax: number; gross: number };
  issuer: { name: string; contact?: string; registrationNumber?: string; address: string; tel: string; email: string };
}

export function ReceiptDocument(d: ReceiptPdfData) {
  return (
    <Document title={`領収書 ${d.number}`}>
      <Page size="A4" style={s.page}>
        <View style={s.top}>
          <Text style={s.title}>領収書</Text>
          <View>
            <Text style={s.meta}>No. {d.number}</Text>
            <Text style={s.meta}>発行日　{d.issuedLabel}</Text>
          </View>
        </View>

        <View style={s.toRow}>
          <Text style={s.toName}>{d.to}</Text>
          <Text style={s.toSuffix}>{d.suffix}</Text>
        </View>

        <View style={s.amountBox}>
          <Text style={s.amountLabel}>金額</Text>
          <Text style={s.amountValue}>{yen(d.amount)}－</Text>
          <Text style={s.amountTax}>（税込）</Text>
        </View>

        <Text style={s.tad}>但し　{d.purpose}として</Text>
        <Text style={s.tad2}>上記の金額を、正に領収いたしました。</Text>
        {d.method ? <Text style={s.method}>お支払い方法：{d.method}</Text> : null}

        <View style={s.table}>
          <View style={[s.tr, { borderTopWidth: 0 }]}>
            <Text style={[s.cLabel, s.th]}>内容</Text>
            <Text style={[s.cDate, s.th]}>実施日</Text>
            <Text style={[s.cAmount, s.th]}>金額（税込）</Text>
          </View>
          <View style={s.tr}>
            <Text style={s.cLabel}>{d.purpose}</Text>
            <Text style={s.cDate}>{d.serviceDateLabel}</Text>
            <Text style={s.cAmount}>{yen(d.amount)}</Text>
          </View>
          <View style={s.tr}>
            <Text style={s.cSumLabel}>{d.tax.rate}%対象（税込）</Text>
            <Text style={s.cSumAmount}>{yen(d.tax.gross)}</Text>
          </View>
          <View style={s.tr}>
            <Text style={s.cSumLabel}>うち消費税（{d.tax.rate}%）</Text>
            <Text style={s.cSumAmount}>{yen(d.tax.tax)}</Text>
          </View>
        </View>
        <Text style={s.note}>※電子データで発行する領収書のため、収入印紙は不要です。</Text>

        <View style={s.issuer}>
          <Text style={s.issuerName}>{d.issuer.name}</Text>
          {d.issuer.contact ? <Text style={s.issuerLine}>代表　{d.issuer.contact}</Text> : null}
          {d.issuer.address.split("\n").map((line, i) => <Text key={i} style={s.issuerLine}>{line}</Text>)}
          <Text style={s.issuerLine}>{d.issuer.tel}　／　{d.issuer.email}</Text>
          {d.issuer.registrationNumber ? <Text style={s.issuerLine}>登録番号　{d.issuer.registrationNumber}</Text> : null}
        </View>
      </Page>
    </Document>
  );
}
