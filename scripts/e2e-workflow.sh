#!/usr/bin/env bash
# =====================================================================
# Lokahita · Module 5.2 — end-to-end workflow verification script
# NGO Registration → AI Pre-screen → Admin Approval → Plain-Text Need →
# AI Extraction → RAG Search → Donation → 80G PDF → Utilization Proof
# =====================================================================
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
J='-H Content-Type:application/json'

step() { printf "\n\033[1;33m── %s ──\033[0m\n" "$1"; }

step "0. Health check"
curl -fsS "$BASE/api/health" | jq .

step "1. NGO registration + AI pre-screen (2A)"
AI_SCREEN=$(curl -fsS -X POST $J "$BASE/api/ai/verify-document" -d '{
  "registeredName": "Sahara Sunrise Welfare Trust",
  "bankAccountHolderName": "Sahara Sunrise Welfare Trust",
  "panNumber": "AASTS4410B",
  "darpanId": "IN/2020/0551234",
  "bankIfsc": "HDFC0001122",
  "doc80gUrl": "https://files.lokahita.in/tmp/80g.pdf",
  "docPanUrl": "https://files.lokahita.in/tmp/pan.pdf"
}')
echo "$AI_SCREEN" | jq .
FUZZY=$(echo "$AI_SCREEN" | jq -r .fuzzy_match_score)

step "2. Submit verification (PENDING_VERIFICATION)"
V=$(curl -fsS -X POST $J "$BASE/api/verifications" -d '{
  "orgName": "Sahara Sunrise", "registeredName": "Sahara Sunrise Welfare Trust",
  "city": "Mumbai", "panNumber": "AASTS4410B", "darpanId": "IN/2020/0551234",
  "bankAccountNumber": "5010044556677", "bankIfsc": "HDFC0001122",
  "bankAccountHolderName": "Sahara Sunrise Welfare Trust",
  "doc80gUrl": "https://files.lokahita.in/tmp/80g.pdf",
  "docPanUrl": "https://files.lokahita.in/tmp/pan.pdf",
  "docRegCertUrl": "https://files.lokahita.in/tmp/reg.pdf"
}')
VID=$(echo "$V" | jq -r .verificationId); NGO_ID=$(echo "$V" | jq -r .ngoId)
echo "verification=$VID ngo=$NGO_ID (fuzzy ${FUZZY}%)"

step "3. Admin approval → VERIFIED badge"
curl -fsS -X POST $J "$BASE/api/admin/verifications/$VID/review" -d '{"action":"APPROVE"}' | jq .verification.status

step "4. Plain-text need → AI extraction (2B)"
AI_PARSE=$(curl -fsS -X POST $J "$BASE/api/ai/extract" -d '{
  "rawText": "Urgently need 40 blankets and 20 sweaters in Andheri, Mumbai before Friday"
}')
echo "$AI_PARSE" | jq .extraction

step "5. Publish need (DRAFT → OPEN, vector indexed)"
NEED=$(curl -fsS -X POST $J "$BASE/api/needs" -d "$(jq -n --arg ngo "$NGO_ID" \
  --argjson ex "$(echo "$AI_PARSE" | jq '.extraction')" \
  --arg title "$(echo "$AI_PARSE" | jq -r '.title')" \
  '{ngoId:$ngo, title:$title, rawText:"Urgently need 40 blankets and 20 sweaters in Andheri, Mumbai before Friday",
    category:$ex.category, urgency:$ex.urgency, quantity:$ex.quantity, unit:"blanket",
    locationCity:$ex.location, deadlineDays:$ex.deadline_days, requiredSkills:$ex.required_skills}')")
NEED_ID=$(echo "$NEED" | jq -r .need.id); echo "need=$NEED_ID"

step "6. Contributor RAG search (2C)"
curl -fsS -X POST $J "$BASE/api/ai/match-search" -d '{"query":"winter blankets for shelter families near Mumbai","limit":3}' | jq '{reply, matches: [.matches[] | {title, finalScore}]}'

step "7. Donation — create Razorpay order (INITIATED)"
ORDER=$(curl -fsS -X POST $J "$BASE/api/donation/create-order" -d "{\"needId\":\"$NEED_ID\",\"amountRupees\":2500,\"units\":10,\"donorName\":\"E2E Donor\",\"donorPan\":\"BQKPM2214F\"}")
ORDER_ID=$(echo "$ORDER" | jq -r .orderId); PAY_ID=$(echo "$ORDER" | jq -r .paymentId); echo "$ORDER" | jq '{orderId, demo}'
SIG=$(node -e "console.log(require('crypto').createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'lokahita_demo_hmac_secret').update('$ORDER_ID|$PAY_ID').digest('hex'))")

step "8. Verify payment → SUCCESS + 80G issued (3.3)"
RCPT=$(curl -fsS -X POST $J "$BASE/api/donation/verify-payment" -d "{\"orderId\":\"$ORDER_ID\",\"paymentId\":\"$PAY_ID\",\"signature\":\"$SIG\"}")
echo "$RCPT" | jq .
DONATION_ID=$(echo "$RCPT" | jq -r .donationId)

step "9. Download 80G PDF receipt"
curl -fsS -o /tmp/80g.pdf "$BASE/api/donation/$DONATION_ID/receipt"
file /tmp/80g.pdf

step "10. Fulfil remainder, then upload utilization proof (3.2)"
LEFT=$(curl -fsS "$BASE/api/needs/$NEED_ID" | jq '.need.quantityRequired - .need.quantityFulfilled')
if [ "$LEFT" -gt 0 ]; then
  ORDER2=$(curl -fsS -X POST $J "$BASE/api/donation/create-order" -d "{\"needId\":\"$NEED_ID\",\"amountRupees\":5000,\"units\":$LEFT,\"donorName\":\"E2E Donor\"}")
  ORDER_ID2=$(echo "$ORDER2" | jq -r .orderId); PAY_ID2=$(echo "$ORDER2" | jq -r .paymentId)
  SIG2=$(node -e "console.log(require('crypto').createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'lokahita_demo_hmac_secret').update('$ORDER_ID2|$PAY_ID2').digest('hex'))")
  curl -fsS -X POST $J "$BASE/api/donation/verify-payment" -d "{\"orderId\":\"$ORDER_ID2\",\"paymentId\":\"$PAY_ID2\",\"signature\":\"$SIG2\"}" | jq '{status, needStatus}'
fi
curl -fsS -X POST $J "$BASE/api/needs/$NEED_ID/proof" -d '{
  "invoices": ["https://cdn.lokahita.in/proof/blankets-invoice.pdf"],
  "photos": ["https://cdn.lokahita.in/proof/distribution-day1.jpg"],
  "geotag": {"lat": 19.1197, "lng": 72.8464}
}' | jq .utilizationReport

printf "\n\033[1;32mOK · Lokahita workflow verified end-to-end\033[0m\n"
