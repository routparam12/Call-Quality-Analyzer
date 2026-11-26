import type { CallAnalysisRecord } from '../types/qa';
import { generateDeterministicWaveform } from '../utils/qaEngine';

export const SEED_CALLS: CallAnalysisRecord[] = [
  {
    id: 'CALL-8491',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'enterprise_billing_escalation_8491.wav',
    analyzedAt: '2026-11-25 09:14 UTC',
    durationSec: 462,
    channel: 'Escalation Line',
    csaName: 'Rohan Deshmukh',
    csaId: 'CSA-104',
    customerName: 'Vikram Nair (Veltrix FinTech)',
    customerTier: 'Enterprise',
    audioSummary:
      'Enterprise customer disputed a duplicate $14,200 seat-overage invoice, used profanity toward the agent, and threatened immediate contract cancellation. Agent failed to verify the billing grace clause and escalated defensively.',
    transcript: [
      {
        timestamp: '00:08',
        speaker: 'CSA',
        text: 'Enterprise billing support, Rohan speaking. How can I assist today?',
        emotion: 'neutral',
      },
      {
        timestamp: '00:19',
        speaker: 'Customer',
        text: 'Your system double-billed us fourteen thousand dollars overnight. This is complete garbage—who runs this clown show?',
        emotion: 'angry',
      },
      {
        timestamp: '00:44',
        speaker: 'CSA',
        text: 'Sir, please watch your tone. Seat overages are billed automatically on the 24th, so the charge is valid.',
        emotion: 'frustrated',
      },
      {
        timestamp: '01:18',
        speaker: 'Customer',
        text: 'Don’t lecture me on my tone! We signed an Enterprise Flex amendment in October with a 30-day true-up window. You clearly have no idea how your own contracts work.',
        emotion: 'angry',
      },
      {
        timestamp: '02:35',
        speaker: 'CSA',
        text: 'I do not see any amendment on this screen, and honestly if you keep shouting I am going to disconnect this line right now.',
        emotion: 'frustrated',
      },
      {
        timestamp: '03:50',
        speaker: 'Customer',
        text: 'Disconnect me and our legal team sends termination notice before noon. Put a director on the line.',
        emotion: 'angry',
      },
    ],
    subagents: {
      abuse: {
        severity: 'severe',
        score: 82,
        detectedBy: 'Both',
        categories: ['Verbal Hostility', 'Profanity & Insults', 'Threatened Abrupt Disconnect Without SOP Warning'],
        evidenceQuotes: [
          {
            timestamp: '00:19',
            speaker: 'Customer',
            quote: 'This is complete garbage—who runs this clown show?',
          },
          {
            timestamp: '02:35',
            speaker: 'CSA',
            quote: 'Honestly if you keep shouting I am going to disconnect this line right now.',
          },
        ],
        complianceBreach: true,
        summary:
          'Customer initiated hostile personal insults; CSA violated Enterprise Disconnect Protocol SOP-402 by threatening immediate termination without issuing the structured two-step de-escalation warning or checking CRM contract amendments.',
      },
      sentiment: {
        overallPolarity: 'negative',
        customerStartScore: -78,
        customerEndScore: -92,
        csaComposureScore: 41,
        trajectory: [
          { phase: 'Opening', customerScore: -78, csaScore: 76 },
          { phase: 'Dispute', customerScore: -84, csaScore: 54 },
          { phase: 'Escalation', customerScore: -90, csaScore: 36 },
          { phase: 'Closing', customerScore: -92, csaScore: 41 },
        ],
        keyTriggers: [
          'Unverified $14,200 invoice charge',
          'CSA saying "watch your tone" instead of acknowledging financial impact',
          'Missing Enterprise Flex amendment lookup',
        ],
        summary:
          'Customer entered highly agitated and deteriorated further after feeling dismissed. CSA composure fell sharply under verbal pressure.',
      },
      product: {
        productArea: 'Enterprise Billing & Seat True-Up',
        accuracyScore: 48,
        knowledgeGaps: [
          'Missed Enterprise Flex 30-day seat true-up grace clause in CRM Billing Amendments tab',
          'Stated automated overage charges are final without mentioning temporary credit hold workflow',
        ],
        productIssuesRaised: [
          'Billing engine triggered immediate overage invoice despite active Enterprise Flex contract flag',
        ],
        verifiedFacts: ['Standard Growth plans bill seat overages on the 24th'],
        recommendedKbArticles: [
          'KB-4102: Enterprise Flex 30-Day True-Up Exceptions',
          'KB-4019: Issuing Provisional Billing Dispute Holds',
        ],
        summary:
          'Critical product & billing policy inaccuracy. The agent applied Standard tier billing rules to an Enterprise account with a custom true-up addendum.',
      },
      customerSupporter: {
        resolutionStatus: 'escalated',
        churnRisk: 'critical',
        unmetNeeds: [
          'Immediate provisional hold on $14,200 overage invoice',
          'Verification of October Enterprise Flex contract addendum',
          'Executive callback from Enterprise Account Director within 2 hours',
        ],
        recommendedFollowUp:
          'Trigger Priority Billing Audit ticket, apply temporary credit hold immediately, and assign Account Director callback.',
        outreachDraft:
          'Dear Vikram, thank you for bringing the $14,200 overage invoice to our immediate attention. We have placed a provisional hold on the charge while our Enterprise Billing Lead reconciles your October Flex amendment. Our Account Director will reach out directly by 11:30 AM today.',
        summary:
          'High-value Enterprise account ($180K ARR) is at immediate termination risk unless billing hold and executive apology are delivered today.',
      },
      csaSupporter: {
        empathyScore: 38,
        sopAdherenceScore: 44,
        deEscalationRating: 35,
        strengths: ['Answered within 8-second SLA with clear opening identification'],
        missedOpportunities: [
          'Failed to validate the customer’s stress over a $14,200 unexpected charge',
          'Skipped CRM Contract Amendments drawer before declaring invoice valid',
          'Used confrontational phrasing ("watch your tone") that escalated hostility',
        ],
        coachingDrills: [
          'Drill 1: Two-step verbal de-escalation script under abusive customer pressure (SOP-402)',
          'Drill 2: Enterprise CRM billing addendum verification checklist',
        ],
        summary:
          'Immediate 1-on-1 coaching session required on hostile-caller boundary phrasing and Enterprise billing lookup workflow.',
      },
    },
    csaReview: {
      overallScore: 46,
      grade: 'F',
      verdict: 'Failed QA — Compliance breach on disconnect warning protocol and inaccurate Enterprise billing policy statement.',
      commendations: ['Prompt greeting within SLA'],
      actionItems: [
        'Complete SOP-402 De-Escalation & Disconnect Protocol refresher before next shift',
        'Review Enterprise Flex True-Up lookup procedure with Team Lead',
      ],
      compliancePassed: false,
    },
    userReview: {
      satisfactionIndex: 14,
      accountHealth: 'critical',
      experienceSummary:
        'Enterprise customer experienced severe billing friction compounded by dismissive support handling and an unresolved $14.2K dispute.',
      keyFrictionPoints: [
        'Automated overage charge ignored contracted 30-day true-up window',
        'Agent threatened disconnect instead of escalating to Billing Lead',
      ],
      nextBestAction: 'Apply immediate billing credit hold and initiate Account Director save call within 2 hours.',
    },
    priority: 'critical',
    priorityReasons: [
      'Severe verbal abuse or harassment detected',
      'Regulatory or script compliance breach',
      'Critical enterprise churn risk',
      'CSA QA score critically low (46/100)',
    ],
    flagStatus: 'open',
    assignedReviewer: 'Ananya Sen (QA Lead)',
    waveform: generateDeterministicWaveform('CALL-8491-severe', 0.96),
    source: 'seeded',
  },
  {
    id: 'CALL-8492',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'sso_saml_outage_recovery_8492.wav',
    analyzedAt: '2026-11-25 09:28 UTC',
    durationSec: 538,
    channel: 'Enterprise Support',
    csaName: 'Meera Krishnan',
    csaId: 'CSA-112',
    customerName: 'Daniel Park (Northstar Logistics)',
    customerTier: 'Enterprise',
    audioSummary:
      'Customer IT admin was locked out of 420 employee seats following an Okta SAML certificate rotation. CSA stayed calm, guided live metadata re-upload, restored access in 7 minutes, and earned strong customer praise.',
    transcript: [
      {
        timestamp: '00:06',
        speaker: 'CSA',
        text: 'Enterprise Technical Support, this is Meera. I see your priority ticket about the Okta SAML lockouts—let’s get your team back online right away.',
        emotion: 'empathetic',
      },
      {
        timestamp: '00:24',
        speaker: 'Customer',
        text: 'Thanks Meera, our dispatch center has 420 people staring at an Invalid Assertion Signature screen since 8:55 AM. Operations is breathing down my neck.',
        emotion: 'frustrated',
      },
      {
        timestamp: '01:02',
        speaker: 'CSA',
        text: 'I understand how urgent a floor lockout is. Let’s use your break-glass admin URL first so you don’t lose console access, then upload the new X.509 cert fingerprint together.',
        emotion: 'calm',
      },
      {
        timestamp: '04:15',
        speaker: 'Customer',
        text: 'Uploaded the SHA-256 cert and toggled dual-cert staging. Testing a dispatch login now... it went straight through!',
        emotion: 'relieved',
      },
      {
        timestamp: '06:40',
        speaker: 'CSA',
        text: 'Confirmed healthy SAML assertions on our auth telemetry. I am also sending you our automated cert expiry webhook guide so you get 30-day alerts next year.',
        emotion: 'empathetic',
      },
      {
        timestamp: '07:12',
        speaker: 'Customer',
        text: 'You seriously saved our morning shift. Best support call I have had all year.',
        emotion: 'relieved',
      },
    ],
    subagents: {
      abuse: {
        severity: 'none',
        score: 0,
        detectedBy: 'None',
        categories: [],
        evidenceQuotes: [],
        complianceBreach: false,
        summary: 'Zero abusive language or policy issues. Professional, respectful exchange throughout.',
      },
      sentiment: {
        overallPolarity: 'positive',
        customerStartScore: -52,
        customerEndScore: 91,
        csaComposureScore: 97,
        trajectory: [
          { phase: 'Opening', customerScore: -52, csaScore: 94 },
          { phase: 'Triage', customerScore: -18, csaScore: 96 },
          { phase: 'Resolution', customerScore: 76, csaScore: 98 },
          { phase: 'Closing', customerScore: 91, csaScore: 97 },
        ],
        keyTriggers: [
          'Proactive ticket context read before customer had to repeat issue',
          'Safe break-glass URL guidance prevented secondary lockout',
          'Preventative 30-day cert expiry webhook recommendation',
        ],
        summary: 'Exceptional +143-point sentiment recovery from stressed lockout to enthusiastic customer advocacy.',
      },
      product: {
        productArea: 'SSO & SAML Identity',
        accuracyScore: 98,
        knowledgeGaps: [],
        productIssuesRaised: ['Customer requested clearer in-app banner before SAML X.509 certificate expiration'],
        verifiedFacts: [
          'Break-glass admin bypass URL procedure',
          'Dual-certificate SAML staging rotation',
          'SHA-256 fingerprint validation',
        ],
        recommendedKbArticles: ['KB-2204: Automated SAML Certificate Expiry Webhooks'],
        summary: 'Flawless technical execution and accurate adherence to Identity Security engineering documentation.',
      },
      customerSupporter: {
        resolutionStatus: 'resolved',
        churnRisk: 'low',
        unmetNeeds: ['Optional 30-day expiry webhook setup confirmation'],
        recommendedFollowUp: 'Send follow-up email with KB-2204 webhook snippet and log UX feature request for cert countdown banner.',
        outreachDraft:
          'Hi Daniel, glad we could get all 420 dispatch seats back online quickly today. Attached is the 30-day SAML certificate expiry webhook guide we discussed.',
        summary: 'High-impact operational rescue strengthened enterprise trust and renewal confidence.',
      },
      csaSupporter: {
        empathyScore: 96,
        sopAdherenceScore: 98,
        deEscalationRating: 95,
        strengths: [
          'Opened with full ticket context—eliminated customer repetition',
          'Balanced empathy with decisive step-by-step technical command',
          'Proactively prevented future recurrence with expiry webhook guidance',
        ],
        missedOpportunities: ['None identified—benchmark call suitable for onboarding library'],
        coachingDrills: ['Nominate call recording for Q4 Enterprise Gold Standard QA Library'],
        summary: 'Exemplary enterprise technical support performance across every QA rubric.',
      },
    },
    csaReview: {
      overallScore: 97,
      grade: 'A',
      verdict: 'Gold Standard QA Pass — Fast root-cause resolution, deep product mastery, and outstanding customer reassurance.',
      commendations: [
        'Restored 420-seat SAML lockout in under 7 minutes',
        'Converted high-stress outage into +91 positive closing sentiment',
      ],
      actionItems: ['Share recording as calibration benchmark in weekly QA huddle'],
      compliancePassed: true,
    },
    userReview: {
      satisfactionIndex: 96,
      accountHealth: 'healthy',
      experienceSummary:
        'Customer received immediate, expert resolution to a mission-critical dispatch outage and left expressing high loyalty.',
      keyFrictionPoints: ['No advance in-app alert prior to Okta SAML certificate expiration'],
      nextBestAction: 'Log product enhancement ticket for SAML cert expiry banner and close follow-up loop.',
    },
    priority: 'normal',
    priorityReasons: ['Standard QA threshold met'],
    flagStatus: 'resolved',
    assignedReviewer: 'Ananya Sen (QA Lead)',
    waveform: generateDeterministicWaveform('CALL-8492-gold', 0.58),
    source: 'seeded',
  },
  {
    id: 'CALL-8493',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'webhook_data_loss_escalation_8493.wav',
    analyzedAt: '2026-11-25 09:45 UTC',
    durationSec: 615,
    channel: 'Enterprise Support',
    csaName: 'Arjun Verma',
    csaId: 'CSA-119',
    customerName: 'Claire Dubois (Helios Commerce)',
    customerTier: 'Enterprise',
    audioSummary:
      'Customer reported dropped order-confirmation webhooks for 4 hours after API v3 migration. Agent incorrectly claimed webhook retries are not supported on v3, leaving customer frustrated and considering migration.',
    transcript: [
      {
        timestamp: '00:12',
        speaker: 'CSA',
        text: 'Hello, Arjun here from Support. I see you submitted an API webhook ticket.',
        emotion: 'neutral',
      },
      {
        timestamp: '00:28',
        speaker: 'Customer',
        text: 'We migrated to API v3 last night and lost 1,900 order-confirmation webhooks between 2 AM and 6 AM. Are those events queued in a dead-letter replay buffer?',
        emotion: 'frustrated',
      },
      {
        timestamp: '01:22',
        speaker: 'CSA',
        text: 'Um, in API v3 we removed automatic retries to keep latency low, so once a webhook fails it is permanently discarded.',
        emotion: 'neutral',
      },
      {
        timestamp: '02:04',
        speaker: 'Customer',
        text: 'Permanently discarded?! That directly contradicts what your Solutions Architect promised us during renewal. We cannot run checkout fulfillment without replay guarantees.',
        emotion: 'angry',
      },
      {
        timestamp: '04:10',
        speaker: 'CSA',
        text: 'Let me check with engineering and email you tomorrow morning.',
        emotion: 'neutral',
      },
    ],
    subagents: {
      abuse: {
        severity: 'low',
        score: 14,
        detectedBy: 'None',
        categories: ['Elevated Frustration (Non-Abusive)'],
        evidenceQuotes: [],
        complianceBreach: false,
        summary: 'No verbal abuse detected; customer frustration stemmed directly from inaccurate technical statements.',
      },
      sentiment: {
        overallPolarity: 'negative',
        customerStartScore: -42,
        customerEndScore: -74,
        csaComposureScore: 76,
        trajectory: [
          { phase: 'Opening', customerScore: -42, csaScore: 80 },
          { phase: 'Misdiagnosis', customerScore: -68, csaScore: 72 },
          { phase: 'Closing', customerScore: -74, csaScore: 76 },
        ],
        keyTriggers: [
          'Incorrect claim that API v3 permanently discards failed webhooks',
          'Passive 24-hour email turnaround offered during active checkout outage',
        ],
        summary: 'Calm delivery could not offset the severe trust loss caused by wrong product architecture information.',
      },
      product: {
        productArea: 'API v3 Webhooks & Replay',
        accuracyScore: 34,
        knowledgeGaps: [
          'API v3 DOES support exponential backoff retries for 24 hours plus 72-hour Dead-Letter Queue (DLQ) replay via POST /v3/webhooks/replay',
          'Failed to check customer webhook signing secret mismatch introduced during v3 migration',
        ],
        productIssuesRaised: ['Possible v3 webhook HMAC header change broke customer endpoint verification'],
        verifiedFacts: ['API v3 does optimize delivery latency'],
        recommendedKbArticles: [
          'KB-5108: API v3 Webhook Dead-Letter Replay Endpoint',
          'KB-5112: Migrating HMAC Signature Headers from v2 to v3',
        ],
        summary:
          'Severe product knowledge failure. Agent misinformed an Enterprise customer that lost events were unrecoverable when a 72-hour DLQ replay API exists.',
      },
      customerSupporter: {
        resolutionStatus: 'unresolved',
        churnRisk: 'high',
        unmetNeeds: [
          'Immediate confirmation that 1,900 webhooks are safely recoverable in 72h DLQ',
          'Live Solutions Engineer assistance to replay events and verify HMAC header',
        ],
        recommendedFollowUp:
          'Assign Tier-2 API Engineer immediately to correct misinformation and run POST /v3/webhooks/replay before 72h window expires.',
        outreachDraft:
          'Hi Claire, we are following up urgently to clarify our earlier call: your 1,900 API v3 webhook events are preserved in our 72-hour Dead-Letter Queue and can be replayed cleanly. Our Senior API Engineer is standing by now to restore them with you.',
        summary: 'High churn risk caused by preventable misinformation; rapid engineering correction can fully salvage the account.',
      },
      csaSupporter: {
        empathyScore: 61,
        sopAdherenceScore: 55,
        deEscalationRating: 58,
        strengths: ['Maintained calm vocal composure throughout call'],
        missedOpportunities: [
          'Guessed API v3 behavior instead of consulting internal Knowledge Base or pausing for Tier-2 consult',
          'Offered next-day email on an active P1 order-fulfillment incident',
        ],
        coachingDrills: [
          'Drill 1: API v3 Webhook Architecture & DLQ Replay certification',
          'Drill 2: P1 Severity Triage — when to warm-transfer to Solutions Engineering',
        ],
        summary: 'Agent needs immediate API v3 technical refresher and P1 escalation criteria coaching.',
      },
    },
    csaReview: {
      overallScore: 54,
      grade: 'F',
      verdict: 'QA Escalation — Critical technical inaccuracy regarding API v3 webhook recovery led to unnecessary churn threat.',
      commendations: ['Remained polite and calm on the phone'],
      actionItems: [
        'Never speculate on data-loss behavior without verifying KB documentation',
        'Complete API v3 Migration & DLQ Replay module within 48 hours',
      ],
      compliancePassed: true,
    },
    userReview: {
      satisfactionIndex: 24,
      accountHealth: 'at-risk',
      experienceSummary:
        'Customer left believing 1,900 production checkout events were permanently lost and questioned platform reliability.',
      keyFrictionPoints: [
        'Incorrect agent statement about missing webhook retries',
        'Delayed follow-up window for an active production incident',
      ],
      nextBestAction: 'Dispatch Senior API Engineer immediately to correct statement and execute DLQ replay.',
    },
    priority: 'high',
    priorityReasons: [
      'High customer churn risk',
      'CSA QA score critically low (54/100)',
      'Product guidance inaccuracy (34%)',
      'Unresolved call ended in deep negative sentiment',
    ],
    flagStatus: 'reviewing',
    assignedReviewer: 'Kabir Malhotra (Tech QA)',
    waveform: generateDeterministicWaveform('CALL-8493-api', 0.82),
    source: 'seeded',
  },
  {
    id: 'CALL-8494',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'refund_policy_profanity_8494.wav',
    analyzedAt: '2026-11-25 10:02 UTC',
    durationSec: 344,
    channel: 'Inbound Voice',
    csaName: 'Priya Subramanian',
    csaId: 'CSA-127',
    customerName: 'Marcus Vance (Individual Growth)',
    customerTier: 'Growth',
    audioSummary:
      'Caller used repeated profanity demanding a retroactive 6-month refund on an unused add-on. CSA stayed composed, followed the exact two-step boundary warning SOP, offered a goodwill 1-month credit per policy, and documented cleanly.',
    transcript: [
      {
        timestamp: '00:10',
        speaker: 'Customer',
        text: 'I forgot to turn off the analytics add-on six months ago and you people keep stealing my money. Give me back all six months right now or you’re a bunch of scamming idiots.',
        emotion: 'angry',
      },
      {
        timestamp: '00:34',
        speaker: 'CSA',
        text: 'Marcus, I want to help review your add-on charges right away, and I do ask that we keep our conversation free of profanity so I can stay focused on resolving this for you.',
        emotion: 'calm',
      },
      {
        timestamp: '01:15',
        speaker: 'Customer',
        text: 'Fine, whatever. Just check the usage logs—zero reports run since May!',
        emotion: 'frustrated',
      },
      {
        timestamp: '02:30',
        speaker: 'CSA',
        text: 'I verified zero usage since May and disabled the add-on immediately so you will not be billed again. Under our billing policy I can approve an immediate 60-day goodwill credit right now and submit a supervisor exception review for the remaining balance.',
        emotion: 'empathetic',
      },
      {
        timestamp: '04:05',
        speaker: 'Customer',
        text: 'Alright, getting two months back today and disabling it helps. Send me that confirmation number.',
        emotion: 'neutral',
      },
    ],
    subagents: {
      abuse: {
        severity: 'moderate',
        score: 58,
        detectedBy: 'Customer',
        categories: ['Customer Verbal Insults', 'Accusatory Language'],
        evidenceQuotes: [
          {
            timestamp: '00:10',
            speaker: 'Customer',
            quote: 'Give me back all six months right now or you’re a bunch of scamming idiots.',
          },
        ],
        complianceBreach: false,
        summary:
          'Customer used abusive language initially; CSA delivered an exemplary boundary-setting statement per SOP-402 without escalating tension.',
      },
      sentiment: {
        overallPolarity: 'mixed',
        customerStartScore: -81,
        customerEndScore: 8,
        csaComposureScore: 95,
        trajectory: [
          { phase: 'Opening', customerScore: -81, csaScore: 94 },
          { phase: 'Boundary', customerScore: -48, csaScore: 95 },
          { phase: 'Offer', customerScore: -10, csaScore: 96 },
          { phase: 'Closing', customerScore: 8, csaScore: 95 },
        ],
        keyTriggers: [
          'Unexpected 6-month recurring add-on charges',
          'Calm non-defensive boundary phrasing immediately lowered hostility',
          'Usage log verification + 60-day goodwill credit',
        ],
        summary: 'Strong +89-point de-escalation from abusive opening to cooperative resolution.',
      },
      product: {
        productArea: 'Add-On Subscriptions & Credits',
        accuracyScore: 94,
        knowledgeGaps: [],
        productIssuesRaised: ['Customers lack idle add-on renewal email reminders'],
        verifiedFacts: [
          'Instant add-on cancellation prevents future cycle',
          'Tier-1 60-day goodwill credit authority for verified zero-usage add-ons',
        ],
        recommendedKbArticles: ['KB-1190: Zero-Usage Add-On Goodwill Credit Matrix'],
        summary: 'CSA applied Tier-1 credit authority accurately and verified usage logs before deciding.',
      },
      customerSupporter: {
        resolutionStatus: 'partial',
        churnRisk: 'medium',
        unmetNeeds: ['Supervisor decision on months 3–6 exception request'],
        recommendedFollowUp: 'Ensure Billing Supervisor closes exception ticket within 24 hours and emails final credit memo.',
        outreachDraft:
          'Hi Marcus, your analytics add-on is now disabled and your 60-day goodwill credit has been issued (Ref #CR-9921). Our Billing Supervisor will follow up by tomorrow regarding your remaining exception request.',
        summary: 'Customer stabilized; timely supervisor follow-up will preserve retention.',
      },
      csaSupporter: {
        empathyScore: 91,
        sopAdherenceScore: 96,
        deEscalationRating: 94,
        strengths: [
          'Textbook SOP-402 respectful boundary phrasing',
          'Checked telemetry usage logs to validate customer claim objectively',
          'Closed with clear confirmation number and timeline',
        ],
        missedOpportunities: ['Could have offered brief screen-share on billing notification alerts'],
        coachingDrills: ['Highlight boundary phrasing in team de-escalation showcase'],
        summary: 'High-discipline handling of an abusive billing call—protects both agent wellbeing and customer retention.',
      },
    },
    csaReview: {
      overallScore: 92,
      grade: 'A',
      verdict: 'Strong QA Pass — Model de-escalation under customer verbal abuse with strict policy compliance.',
      commendations: [
        'De-escalated abusive caller within 45 seconds using respectful SOP-402 phrasing',
        'Verified usage telemetry before applying exact 60-day Tier-1 credit authority',
      ],
      actionItems: ['Track supervisor exception ticket SLA to closure'],
      compliancePassed: true,
    },
    userReview: {
      satisfactionIndex: 66,
      accountHealth: 'watch',
      experienceSummary:
        'Customer arrived furious about unnoticed recurring add-on fees and left appeased by immediate cancellation and partial credit.',
      keyFrictionPoints: ['No automated alert when paid add-on sits unused for >60 days'],
      nextBestAction: 'Complete supervisor billing exception review within 24 hours.',
    },
    priority: 'high',
    priorityReasons: ['Moderate abusive language flagged'],
    flagStatus: 'open',
    assignedReviewer: 'Ananya Sen (QA Lead)',
    waveform: generateDeterministicWaveform('CALL-8494-abuse-handled', 0.78),
    source: 'seeded',
  },
  {
    id: 'CALL-8495',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'mobile_sdk_crash_walkthrough_8495.wav',
    analyzedAt: '2026-11-25 10:19 UTC',
    durationSec: 412,
    channel: 'Inbound Voice',
    csaName: 'Meera Krishnan',
    csaId: 'CSA-112',
    customerName: 'Sonia Patel (Kinetix Health)',
    customerTier: 'Growth',
    audioSummary:
      'Mobile developer called about iOS SDK 4.2 audio buffer crash on iOS 19 beta. CSA reproduced the crash log signature, provided the async thread patch, and logged a bug ticket with Mobile Engineering.',
    transcript: [
      {
        timestamp: '00:09',
        speaker: 'CSA',
        text: 'Developer Support, Meera speaking. How can I help with your integration today?',
        emotion: 'neutral',
      },
      {
        timestamp: '00:22',
        speaker: 'Customer',
        text: 'Our iOS app crashes inside VoiceCaptureSession whenever users toggle Bluetooth headphones on SDK 4.2.',
        emotion: 'frustrated',
      },
      {
        timestamp: '01:40',
        speaker: 'CSA',
        text: 'I recognize that AVAudioSession route-change crash. Setting audioRouteResetMode to deferred in SDK 4.2.1 resolves the thread race condition—let me walk you through the two-line config.',
        emotion: 'calm',
      },
      {
        timestamp: '05:15',
        speaker: 'Customer',
        text: 'Tested toggling AirPods four times—no crash! Appreciate the quick turnaround.',
        emotion: 'relieved',
      },
    ],
    subagents: {
      abuse: {
        severity: 'none',
        score: 0,
        detectedBy: 'None',
        categories: [],
        evidenceQuotes: [],
        complianceBreach: false,
        summary: 'Clean, constructive technical support session.',
      },
      sentiment: {
        overallPolarity: 'positive',
        customerStartScore: -24,
        customerEndScore: 84,
        csaComposureScore: 94,
        trajectory: [
          { phase: 'Opening', customerScore: -24, csaScore: 92 },
          { phase: 'Debugging', customerScore: 30, csaScore: 94 },
          { phase: 'Closing', customerScore: 84, csaScore: 94 },
        ],
        keyTriggers: ['Fast recognition of known SDK 4.2.1 Bluetooth route-change patch'],
        summary: 'Smooth, reassuring engineering collaboration with strong positive close.',
      },
      product: {
        productArea: 'Mobile Voice SDK',
        accuracyScore: 96,
        knowledgeGaps: [],
        productIssuesRaised: ['Bluetooth audio route-change race condition in iOS SDK 4.2'],
        verifiedFacts: ['SDK 4.2.1 deferred audioRouteResetMode workaround'],
        recommendedKbArticles: ['KB-3044: iOS SDK 4.2.1 Bluetooth Route Change Patch'],
        summary: 'Accurate, up-to-date SDK guidance aligned with release notes.',
      },
      customerSupporter: {
        resolutionStatus: 'resolved',
        churnRisk: 'low',
        unmetNeeds: [],
        recommendedFollowUp: 'Notify customer automatically when SDK 4.3 ships with permanent fix.',
        outreachDraft:
          'Hi Sonia, happy we resolved the Bluetooth route-change crash on your build. I have subscribed your account to the SDK 4.3 release notes.',
        summary: 'Issue fully resolved in one call; healthy developer relationship.',
      },
      csaSupporter: {
        empathyScore: 88,
        sopAdherenceScore: 94,
        deEscalationRating: 90,
        strengths: ['Immediate root-cause diagnosis', 'Verified fix live before ending call'],
        missedOpportunities: ['Could have asked if Android SDK team needed any parity guidance'],
        coachingDrills: ['No remedial coaching required'],
        summary: 'Consistent high-bar technical support delivery.',
      },
    },
    csaReview: {
      overallScore: 93,
      grade: 'A',
      verdict: 'QA Pass — Rapid technical diagnosis and live verification.',
      commendations: ['Resolved iOS SDK crash on first contact'],
      actionItems: ['Continue linking engineering Jira bugs directly to customer tickets'],
      compliancePassed: true,
    },
    userReview: {
      satisfactionIndex: 90,
      accountHealth: 'healthy',
      experienceSummary: 'Developer resolved a production-blocking Bluetooth crash in a single 7-minute call.',
      keyFrictionPoints: ['Release note for SDK 4.2.1 workaround was hard to find in docs search'],
      nextBestAction: 'Close ticket and subscribe customer to SDK 4.3 update notice.',
    },
    priority: 'normal',
    priorityReasons: ['Standard QA threshold met'],
    flagStatus: 'resolved',
    assignedReviewer: 'Kabir Malhotra (Tech QA)',
    waveform: generateDeterministicWaveform('CALL-8495-sdk', 0.52),
    source: 'seeded',
  },
  {
    id: 'CALL-8496',
    batchId: 'BATCH-2026-11-25A',
    fileName: 'data_export_gdpr_delay_8496.wav',
    analyzedAt: '2026-11-25 10:41 UTC',
    durationSec: 489,
    channel: 'Escalation Line',
    csaName: 'Arjun Verma',
    csaId: 'CSA-119',
    customerName: 'Henrik Lindholm (Nordic Freight AB)',
    customerTier: 'Enterprise',
    audioSummary:
      'EU compliance officer followed up on a GDPR subject-access data export delayed 12 days. Agent gave vague ETA without escalating to Privacy Ops, risking statutory 30-day SLA.',
    transcript: [
      {
        timestamp: '00:14',
        speaker: 'Customer',
        text: 'We submitted GDPR data export request #DSAR-771 twelve days ago. Our DPO requires a confirmed delivery timestamp today.',
        emotion: 'frustrated',
      },
      {
        timestamp: '01:08',
        speaker: 'CSA',
        text: 'Exports usually take a couple of weeks depending on queue volume. I would just wait until next week and check your inbox.',
        emotion: 'neutral',
      },
      {
        timestamp: '02:19',
        speaker: 'Customer',
        text: '“Just wait” is not acceptable for EU statutory compliance. Who owns Privacy Operations escalation?',
        emotion: 'angry',
      },
      {
        timestamp: '03:55',
        speaker: 'CSA',
        text: 'I can put a note on the ticket so someone looks at it soon.',
        emotion: 'neutral',
      },
    ],
    subagents: {
      abuse: {
        severity: 'none',
        score: 8,
        detectedBy: 'None',
        categories: ['Regulatory Compliance SLA Risk'],
        evidenceQuotes: [],
        complianceBreach: true,
        summary:
          'No verbal abuse, but CSA breached Privacy SOP-901 by failing to trigger mandatory P1 Privacy Ops escalation for DSAR tickets aged >10 days.',
      },
      sentiment: {
        overallPolarity: 'negative',
        customerStartScore: -35,
        customerEndScore: -66,
        csaComposureScore: 80,
        trajectory: [
          { phase: 'Opening', customerScore: -35, csaScore: 82 },
          { phase: 'Vague ETA', customerScore: -58, csaScore: 79 },
          { phase: 'Closing', customerScore: -66, csaScore: 80 },
        ],
        keyTriggers: ['Dismissive "just wait until next week" response on GDPR statutory request'],
        summary: 'Regulatory anxiety escalated sharply because the agent failed to provide an accountable Privacy Ops owner.',
      },
      product: {
        productArea: 'GDPR & Privacy Exports',
        accuracyScore: 52,
        knowledgeGaps: [
          'DSAR exports older than 10 days require immediate Slack/PagerDuty routing to Privacy Ops (SOP-901)',
          'Admin portal provides real-time DSAR job hash status that CSA never checked',
        ],
        productIssuesRaised: ['DSAR export job #DSAR-771 appears stalled in archive worker queue'],
        verifiedFacts: ['Standard export queue runs asynchronously'],
        recommendedKbArticles: ['SOP-901: GDPR DSAR Escalation & Statutory Timelines'],
        summary: 'Agent lacked awareness of mandatory privacy escalation workflows and DSAR status tooling.',
      },
      customerSupporter: {
        resolutionStatus: 'unresolved',
        churnRisk: 'high',
        unmetNeeds: ['Confirmed Privacy Ops owner and exact DSAR-771 delivery ETA'],
        recommendedFollowUp: 'Page Privacy Ops immediately to unblock #DSAR-771 and email DPO written SLA commitment within 4 hours.',
        outreachDraft:
          'Dear Henrik, we have escalated GDPR request #DSAR-771 directly to our Privacy Operations Lead with P1 priority. We will deliver a confirmed completion timestamp and export package update within 4 hours.',
        summary: 'Legal and trust exposure requires same-day Privacy Operations intervention.',
      },
      csaSupporter: {
        empathyScore: 54,
        sopAdherenceScore: 42,
        deEscalationRating: 52,
        strengths: ['Polite tone throughout conversation'],
        missedOpportunities: [
          'Failed to treat statutory GDPR deadline with required urgency',
          'Did not look up DSAR job queue state or invoke SOP-901',
        ],
        coachingDrills: ['Mandatory Privacy & GDPR Escalation Compliance Certification (SOP-901)'],
        summary: 'Requires mandatory compliance workflow coaching on statutory privacy escalations.',
      },
    },
    csaReview: {
      overallScore: 58,
      grade: 'F',
      verdict: 'Failed Compliance Check — Missed mandatory SOP-901 escalation for aged GDPR DSAR request.',
      commendations: ['Courteous tone'],
      actionItems: [
        'Complete Privacy SOP-901 certification',
        'Always verify job status in Admin Console before quoting ETAs',
      ],
      compliancePassed: false,
    },
    userReview: {
      satisfactionIndex: 28,
      accountHealth: 'at-risk',
      experienceSummary:
        'Enterprise DPO received a casual brush-off on a legally sensitive GDPR data export request.',
      keyFrictionPoints: ['12-day stalled DSAR export queue', 'No concrete escalation owner provided on call'],
      nextBestAction: 'Escalate #DSAR-771 to Privacy Ops P1 queue and send formal DPO status letter today.',
    },
    priority: 'critical',
    priorityReasons: [
      'Regulatory or script compliance breach',
      'High customer churn risk',
      'CSA QA score critically low (58/100)',
      'Product guidance inaccuracy (52%)',
    ],
    flagStatus: 'open',
    assignedReviewer: 'Ananya Sen (QA Lead)',
    waveform: generateDeterministicWaveform('CALL-8496-gdpr', 0.86),
    source: 'seeded',
  },
];

export interface SampleCallPreset {
  id: string;
  label: string;
  fileName: string;
  csaName: string;
  customerName: string;
  channel: CallAnalysisRecord['channel'];
  customerTier: CallAnalysisRecord['customerTier'];
  transcript: string;
}

export const SAMPLE_TRANSCRIPT_PRESETS: SampleCallPreset[] = [
  {
    id: 'preset-escalation',
    label: 'Abusive Billing Dispute (High Risk)',
    fileName: 'billing_dispute_escalation_sample.wav',
    csaName: 'Rohan Deshmukh',
    customerName: 'Nadia Alvarez (Cinder Retail)',
    channel: 'Escalation Line',
    customerTier: 'Enterprise',
    transcript: `[00:07] CSA: Billing support, Rohan speaking. How can I help?
[00:16] Customer: You charged our corporate card twice for annual renewal! This is ridiculous, fix your broken billing system or I will blast your company everywhere. You people are completely incompetent!
[00:48] CSA: Ma'am, I hear how stressful a duplicate charge is. I do want to help you right away, and I ask that we keep personal insults out of the call so I can resolve this fast.
[01:15] Customer: Fine, just tell me when my $8,400 is coming back.
[01:52] CSA: I see the duplicate authorization hold from our payment retry job. I have already voided the second transaction #TX-4481 and emailed your finance receipt. The hold drops off within 24 hours.
[02:45] Customer: Okay, I see the void receipt in my inbox. Thank you for actually handling it quickly.`,
  },
  {
    id: 'preset-product-gap',
    label: 'Product Accuracy Gap (AI Routing Bug)',
    fileName: 'ai_routing_config_sample.wav',
    csaName: 'Arjun Verma',
    customerName: 'Liam O’Connor (Bramble SaaS)',
    channel: 'Enterprise Support',
    customerTier: 'Growth',
    transcript: `[00:05] CSA: Support desk, Arjun speaking.
[00:18] Customer: Our multi-language ticket routing rule stopped assigning German tickets to our Berlin queue after yesterday's update.
[00:54] CSA: Oh, German routing is only available on the Legacy Enterprise plan now, so your Growth plan won't support it anymore.
[01:28] Customer: What? We have been using German routing on Growth for nine months! Nobody notified us of any deprecation. If you broke our SLA routing silently, we are switching vendors this quarter.
[02:30] CSA: Sorry about that, you would need to speak with Sales to upgrade.`,
  },
];
