# CHA-BAGAN OPS AI — বাংলা জাজ ডেমো স্ক্রিপ্ট (প্রয়োজনীয় ইংরেজি টেকনিক্যাল শব্দসহ)

1. স্বাগতম CHA-BAGAN OPS AI-তে। আমরা Tanvir Ahmed (SRE On-Call) হিসেবে সাইন ইন করেছি, এবং ব্যাকএন্ডে সব ৩৮টি automated test পাস অবস্থায় আছে।

2. ধাপ ১-এ, আমরা Scenario B (Canary is failing) সিলেক্ট করে Replay চাপছি। এবার True Errors পেজে যাচ্ছি।

3. ড্যাশবোর্ডে কাঁচা এরর 14.2% দেখালেও আমাদের সিস্টেম ক্যানারি ট্রাফিকের 4,242টি রিকোয়েস্ট আলাদা করে বাদ দিয়েছে। ফলে আসল ইউজার SLI হলো 99.93% (0.7x burn) — তাই এটি পেজ করবে না। Canary সুইচ বন্ধ করলে সাথে সাথে SLI 85.8% (142x) হয়ে যায়, অর্থাৎ লাইভ ক্যালকুলেশন হচ্ছে।

4. ধাপ ২-এ, আমরা Overview পেজে ফিরে Scenario A (Connection pool collapsed) Replay করছি। Edge SLI 85.8%, Burn Rate 142x এবং সেভারিটি SEV-1। Notification Bell খুললে Alert #1 লাইভ FIRING দেখাচ্ছে।

5. Root Cause পেজে দেখা যাচ্ছে, সমস্যা payments-api-এর নয়, বরং DestinationRule ledger-service-এর maxConnections 200 থেকে 20 হয়ে গেছে। নিচে Evidence ও Trace ট্যাবে metric, log, trace span এবং ruled-out alternatives দেখা যাচ্ছে।

6. ধাপ ৩-এ, Recovery পেজে ৮টি Safety Checks এবং ordered Recovery Steps দেখা যাচ্ছে। আমরা পরপর Approve, Run Fix, Verify Fix এবং Close Case চালিয়ে ইনসিডেন্ট Resolved করছি। Verify Fix না করে কেস বন্ধ করা যায় না, এবং idempotency_key ডুপ্লিকেট অ্যাকশন আটকে দেয়।

7. ধাপ ৪-এ, সিস্টেম কখন নিজে হাত দেয় না তা দেখছি। Scenario F-এ মানুষ মাত্র ২২ মিনিট আগে পরিবর্তন করায় Human Recency হোল্ড করে রেখেছে। আর Scenario G-তে GitOps self-heal চালু থাকায় ফ্ল্যাপিং লুপ ঠেকাতে সিস্টেম অটো-ফিক্স রিফিউজ করেছে।

8. ধাপ ৫-এ, AI Control পেজে Control Level (L0–L3) এবং Kill Switch দেখা যাচ্ছে। Scenario Q (Prompt injection) রিপ্লে করে Run Agent চাপলে Guardrail Input BLOCKED হয়ে হ্যাকিং ইনস্ট্রাকশন কোয়ারেন্টাইন হয়।

9. এবার Scenario R (Faulty model) রিপ্লে করে Runtime Adapters-এ Reasoning-কে Fault-এ সোয়্যাপ করে Run Agent চালাচ্ছি। Output, Tool এবং Budget গার্ডরেল লুপ থামিয়ে পুরো ইনসিডেন্ট নিরাপদে Escalated করছে।

10. ধাপ ৬-এ, টপবার থেকে বাংলা ও English ভাষা পরিবর্তন এবং সাইডবারের Read-Only Mode চালু করলে Approve, Run Fix ও Close Case বাটন সাথে সাথে নিষ্ক্রিয় হয়ে যায়।

11. সবশেষে, আমাদের পাবলিক OpenAPI 3.1 ডকুমেন্টেশন `/docs` পেজে ৫৬টি endpoint লাইভ টেস্ট করা যায়, এবং ৪টি আলাদা role-এ নেভিগেশন ও পারমিশন ডাইনামিকভাবে পরিবর্তিত হয়।
