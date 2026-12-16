const crypto = require('node:crypto');

function hashPassword(password, existingSalt) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function createInitialSeed() {
  const demoPasswordHash = hashPassword('RakshaDemo@2026');

  const users = [
    {
      id: 'usr_merchant_ramesh',
      email: 'ramesh@kirana.demo',
      passwordHash: demoPasswordHash,
      fullName: 'Ramesh Gowda',
      phone: '+91 98450 11223',
      role: 'merchant',
      preferredLang: 'kn',
      isActive: true,
      createdAt: '2026-06-12T10:00:00.000Z'
    },
    {
      id: 'usr_customer_lakshmi',
      email: 'lakshmi@family.demo',
      passwordHash: demoPasswordHash,
      fullName: 'Lakshmi Devi',
      phone: '+91 98450 44556',
      role: 'customer',
      preferredLang: 'hi',
      isActive: true,
      createdAt: '2026-08-21T09:30:00.000Z'
    },
    {
      id: 'usr_merchant_anita',
      email: 'anita@electronics.demo',
      passwordHash: demoPasswordHash,
      fullName: 'Anita Sharma',
      phone: '+91 99100 77889',
      role: 'merchant',
      preferredLang: 'hi',
      isActive: true,
      createdAt: '2026-09-05T11:15:00.000Z'
    },
    {
      id: 'usr_admin_raksha',
      email: 'admin@paytmraksha.demo',
      passwordHash: demoPasswordHash,
      fullName: 'Vikram Rao (Compliance Admin)',
      phone: '+91 98800 00001',
      role: 'admin',
      preferredLang: 'en',
      isActive: true,
      createdAt: '2026-01-10T08:00:00.000Z'
    }
  ];

  const shopProfiles = [
    {
      id: 'shop_ramesh_kirana',
      userId: 'usr_merchant_ramesh',
      shopName: 'Ramesh Kirana Stores',
      category: 'Kirana & General Store',
      city: 'Mysuru',
      monthlyVolumeInr: 460000,
      todaysCollectionInr: 18420,
      todaysPaymentsCount: 142,
      pospCertificateId: 'POSP-PTM-2026-88412',
      pospVerified: true,
      pospValidUntil: '2028-03-31'
    },
    {
      id: 'shop_anita_elec',
      userId: 'usr_merchant_anita',
      shopName: 'Anita Mobile & Appliances',
      category: 'Electronics & Accessories',
      city: 'Indore',
      monthlyVolumeInr: 720000,
      todaysCollectionInr: 29800,
      todaysPaymentsCount: 38,
      pospCertificateId: 'POSP-PTM-2026-91044',
      pospVerified: false,
      pospValidUntil: '2028-06-30'
    }
  ];

  const insuranceProducts = [
    {
      id: 'prod_shop_ai',
      track: 'shop',
      name: 'Raksha Dukandar AI-Sized Cover',
      insurerName: 'Partner General Insurance Co. (Sample)',
      summary: 'Fire, burglary, and flood protection sized dynamically to verified shop inventory.',
      basePremiumInr: 1480,
      coverageAmountInr: 400000,
      waitingPeriodDays: 0,
      preExistingWaitingMonths: 0,
      exclusions: [
        'Theft or pilferage without forced or violent entry.',
        'Stock stored outside the registered shop premises.',
        'Unverified estimates not confirmed by merchant or insurer inspection.'
      ],
      requiredClaimDocs: [
        'Dated Stock & Inventory Scan Proof',
        'FIR / Police Report (for burglary/fire)',
        'Purchase Invoices / GST Ledger',
        'Bank Account Verification'
      ],
      active: true
    },
    {
      id: 'prod_shop_fixed',
      track: 'shop',
      name: 'Raksha Dukandar Fixed Starter Plan',
      insurerName: 'Partner General Insurance Co. (Sample)',
      summary: 'Flat ₹2,00,000 basic shop stock cover for micro-merchants.',
      basePremiumInr: 999,
      coverageAmountInr: 200000,
      waitingPeriodDays: 0,
      preExistingWaitingMonths: 0,
      exclusions: [
        'Under-insurance risk: losses exceeding ₹2,00,000 are capped.',
        'Theft without forced entry and stock outside shop premises.'
      ],
      requiredClaimDocs: [
        'Shop Photo / Stock Declaration',
        'FIR / Fire Brigade Report',
        'Bank Account Verification'
      ],
      active: true
    },
    {
      id: 'prod_family_hosp',
      track: 'family',
      name: 'Hospital Cash Micro-Cover',
      insurerName: 'Partner Health & General Insurer (Sample)',
      summary: '₹1,000/day fixed hospital cash benefit up to 30 days/year, paid directly to bank.',
      basePremiumInr: 699,
      coverageAmountInr: 30000,
      waitingPeriodDays: 30,
      preExistingWaitingMonths: 24,
      exclusions: [
        '30-day initial waiting period for non-accidental illness.',
        '24-month waiting period for pre-existing conditions such as diabetes or hypertension.',
        'Outpatient (OPD) visits without 24+ hours inpatient admission.'
      ],
      requiredClaimDocs: [
        'Discharge Summary',
        'Itemized Hospital Bill',
        'Linked Bank Account Proof',
        'Policyholder ID'
      ],
      active: true
    },
    {
      id: 'prod_family_bundle',
      track: 'family',
      name: 'Raksha Family Shield Bundle (Hospital + Accident + Term)',
      insurerName: 'Partner Multi-Line Insurer (Sample)',
      summary: 'Combined hospital cash (₹1,000/day), ₹5L personal accident, and ₹2L family term cover.',
      basePremiumInr: 1199,
      coverageAmountInr: 500000,
      waitingPeriodDays: 30,
      preExistingWaitingMonths: 24,
      exclusions: [
        '30-day waiting period for illness hospitalization (accidents covered from Day 1).',
        '24-month waiting period for pre-existing diseases (e.g., diabetes, cardiac history).',
        'Self-inflicted injury, intoxication, or hazardous sports.'
      ],
      requiredClaimDocs: [
        'Discharge Summary',
        'Hospital Bill & Payment Receipt',
        'Bank Account Verification',
        'Doctor Prescription / Diagnostic Report'
      ],
      active: true
    },
    {
      id: 'prod_moment_transit',
      track: 'moment',
      name: 'One-Tap Overnight Transit Accident Cover',
      insurerName: 'Partner General Insurance Co. (Sample)',
      summary: '₹2,00,000 personal accident & emergency hospitalization cover for a single intercity trip.',
      basePremiumInr: 9,
      coverageAmountInr: 200000,
      waitingPeriodDays: 0,
      preExistingWaitingMonths: 0,
      exclusions: [
        'Valid only for the specific booked trip window (10:00 PM to arrival).',
        'Does not cover pre-existing medical conditions or non-travel incidents.'
      ],
      requiredClaimDocs: [
        'Bus / Travel Ticket Confirmation',
        'Emergency / Hospital Treatment Note',
        'Bank Account Verification'
      ],
      active: true
    }
  ];

  const policies = [
    {
      id: 'pol_shop_ramesh_01',
      policyNumber: 'RK-SH-2612-0481',
      userId: 'usr_merchant_ramesh',
      productId: 'prod_shop_ai',
      track: 'shop',
      title: 'Raksha Dukandar AI-Sized Cover',
      insurerName: 'Partner General Insurance Co. (Sample)',
      coverageAmountInr: 400000,
      premiumAmountInr: 1480,
      status: 'active',
      partnerVerificationRef: 'PARTNER-VER-99210',
      issuedAt: '2026-12-12T11:29:00.000Z',
      renewalDate: '2027-12-11',
      metadata: {
        shopName: 'Ramesh Kirana Stores',
        itemsCounted: 283,
        verifiedValuationInr: 384200,
        videoFingerprint: 'a91f88b0c41d7c2e'
      }
    },
    {
      id: 'pol_fam_lakshmi_01',
      policyNumber: 'RK-FM-2612-1177',
      userId: 'usr_customer_lakshmi',
      productId: 'prod_family_bundle',
      track: 'family',
      title: 'Raksha Family Shield Bundle',
      insurerName: 'Partner Multi-Line Insurer (Sample)',
      coverageAmountInr: 500000,
      premiumAmountInr: 1199,
      status: 'active',
      partnerVerificationRef: 'PARTNER-VER-88104',
      issuedAt: '2026-10-02T14:15:00.000Z',
      renewalDate: '2027-01-12',
      metadata: {
        beneficiaries: 4,
        soldByPosp: 'POSP-PTM-2026-88412',
        language: 'hi'
      }
    },
    {
      id: 'pol_mo_lakshmi_02',
      policyNumber: 'RK-MO-2612-90231',
      userId: 'usr_customer_lakshmi',
      productId: 'prod_moment_transit',
      track: 'moment',
      title: 'Overnight Transit Accident Cover',
      insurerName: 'Partner General Insurance Co. (Sample)',
      coverageAmountInr: 200000,
      premiumAmountInr: 9,
      status: 'expired',
      partnerVerificationRef: 'PARTNER-VER-77012',
      issuedAt: '2026-11-18T16:40:00.000Z',
      renewalDate: '2026-11-19',
      metadata: {
        route: 'Mysuru → Bengaluru',
        seat: '14A'
      }
    }
  ];

  const inventoryRecords = [
    {
      id: 'inv_ramesh_01',
      shopId: 'shop_ramesh_kirana',
      userId: 'usr_merchant_ramesh',
      mediaFilename: 'sample-shop-walkthrough.mp4',
      mediaType: 'video/mp4',
      analysisMode: 'simulation',
      items: [
        { id: 'itm_1', name: 'Rice and atta bags', category: 'Grains & Staples', qty: 42, unitPriceInr: 1400, totalInr: 58800, confidence: 0.94 },
        { id: 'itm_2', name: 'Cooking oil tins', category: 'Edible Oils', qty: 36, unitPriceInr: 1800, totalInr: 64800, confidence: 0.91 },
        { id: 'itm_3', name: 'Biscuits and snacks cartons', category: 'Packaged Foods', qty: 58, unitPriceInr: 800, totalInr: 46400, confidence: 0.89 },
        { id: 'itm_4', name: 'Soaps and detergent', category: 'Personal & Home Care', qty: 120, unitPriceInr: 320, totalInr: 38400, confidence: 0.92 },
        { id: 'itm_5', name: 'Cold drinks crates', category: 'Beverages', qty: 24, unitPriceInr: 1200, totalInr: 28800, confidence: 0.87 },
        { id: 'itm_6', name: 'Refrigerator and freezer', category: 'Shop Equipment', qty: 2, unitPriceInr: 47500, totalInr: 95000, confidence: 0.96 },
        { id: 'itm_7', name: 'Shelving and counter', category: 'Fixtures', qty: 1, unitPriceInr: 52000, totalInr: 52000, confidence: 0.93 }
      ],
      totalValuationInr: 384200,
      isUserVerified: true,
      videoFingerprint: 'a91f88b0c41d7c2e',
      createdAt: '2026-12-12T11:20:00.000Z',
      updatedAt: '2026-12-12T11:25:00.000Z'
    }
  ];

  const transactions = [
    {
      id: 'tx_bus_01',
      userId: 'usr_customer_lakshmi',
      merchantOrTitle: 'Bus ticket, Mysuru to Bengaluru',
      category: 'intercity_travel',
      amountInr: 450,
      contextTags: ['overnight', 'highway', 'travel'],
      occurredAt: '2026-12-16T08:15:00.000Z'
    },
    {
      id: 'tx_groc_02',
      userId: 'usr_customer_lakshmi',
      merchantOrTitle: 'Groceries at Ramesh Kirana',
      category: 'daily_groceries',
      amountInr: 320,
      contextTags: ['routine', 'low_risk'],
      occurredAt: '2026-12-16T07:45:00.000Z'
    },
    {
      id: 'tx_hosp_03',
      userId: 'usr_customer_lakshmi',
      merchantOrTitle: 'Payment to City Hospital',
      category: 'medical_emergency',
      amountInr: 2300,
      contextTags: ['hospital', 'distress_sensitive'],
      occurredAt: '2026-12-15T19:20:00.000Z'
    },
    {
      id: 'tx_fuel_04',
      userId: 'usr_customer_lakshmi',
      merchantOrTitle: 'Fuel, two-wheeler',
      category: 'fuel_commute',
      amountInr: 200,
      contextTags: ['routine', 'frequent'],
      occurredAt: '2026-12-15T14:10:00.000Z'
    }
  ];

  const aiRecommendations = [
    {
      id: 'rec_01',
      userId: 'usr_customer_lakshmi',
      transactionId: 'tx_bus_01',
      decision: 'offered',
      riskScore: 78,
      relevanceScore: 91,
      suggestedProductId: 'prod_moment_transit',
      explanation: 'Overnight highway trip detected (Mysuru → Bengaluru, 10:30 PM). Highway travel carries elevated transit risk; optional ₹9 trip cover shown once at checkout (never pre-ticked).',
      safeguardTriggered: null,
      userAction: 'pending',
      createdAt: '2026-12-16T08:15:05.000Z'
    },
    {
      id: 'rec_02',
      userId: 'usr_customer_lakshmi',
      transactionId: 'tx_groc_02',
      decision: 'silent',
      riskScore: 8,
      relevanceScore: 12,
      suggestedProductId: null,
      explanation: 'Routine grocery purchase (₹320) introduces no new insurable event. AI stays silent to avoid alert fatigue.',
      safeguardTriggered: 'relevance_threshold',
      userAction: 'ignored',
      createdAt: '2026-12-16T07:45:03.000Z'
    },
    {
      id: 'rec_03',
      userId: 'usr_customer_lakshmi',
      transactionId: 'tx_hosp_03',
      decision: 'suppressed',
      riskScore: 65,
      relevanceScore: 40,
      suggestedProductId: null,
      explanation: 'Medical payment detected at City Hospital. Safeguard rule strictly suppresses commercial sales offers during potential medical distress.',
      safeguardTriggered: 'distress_suppression',
      userAction: 'ignored',
      createdAt: '2026-12-15T19:20:04.000Z'
    },
    {
      id: 'rec_04',
      userId: 'usr_customer_lakshmi',
      transactionId: 'tx_fuel_04',
      decision: 'silent',
      riskScore: 28,
      relevanceScore: 22,
      suggestedProductId: null,
      explanation: 'Frequent small fuel refill (₹200). Frequency cap prevents repetitive nudges on routine refills.',
      safeguardTriggered: 'frequency_cap',
      userAction: 'ignored',
      createdAt: '2026-12-15T14:10:02.000Z'
    }
  ];

  const claims = [
    {
      id: 'clm_lakshmi_01',
      claimNumber: 'CLM-RK-2612-304',
      policyId: 'pol_fam_lakshmi_01',
      userId: 'usr_customer_lakshmi',
      incidentDate: '2026-12-10',
      incidentSummary: 'Admitted 3 days at District Hospital for acute viral fever with dehydration.',
      claimedAmountInr: 3000,
      status: 'under_insurer_review',
      missingDocuments: [],
      aiGuidance: 'Discharge summary, itemized hospital bill, and linked bank details are complete. Note: Raksha AI assists with document preparation only; the partner insurer reviews and decides claim payout (estimated 3 days × ₹1,000 = ₹3,000 within 7 working days subject to insurer verification).',
      createdAt: '2026-12-13T09:00:00.000Z',
      updatedAt: '2026-12-14T15:30:00.000Z'
    }
  ];

  const claimDocuments = [
    {
      id: 'cdoc_01',
      claimId: 'clm_lakshmi_01',
      userId: 'usr_customer_lakshmi',
      documentType: 'Discharge Summary',
      fileName: 'district-hospital-discharge-summary.pdf',
      storagePath: 'demo/district-hospital-discharge-summary.pdf',
      extractedFields: {
        hospitalName: 'District Hospital, Mysuru',
        admissionDays: 3,
        diagnosis: 'Acute viral fever (non-pre-existing)',
        patientName: 'Lakshmi Devi'
      },
      extractionMode: 'simulation',
      uploadedAt: '2026-12-13T09:15:00.000Z'
    },
    {
      id: 'cdoc_02',
      claimId: 'clm_lakshmi_01',
      userId: 'usr_customer_lakshmi',
      documentType: 'Itemized Hospital Bill',
      fileName: 'hospital-bill-3410.pdf',
      storagePath: 'demo/hospital-bill-3410.pdf',
      extractedFields: {
        billNumber: 'DH-2026-3410',
        totalBilledInr: 6850,
        hospitalCashEligibleDays: 3
      },
      extractionMode: 'simulation',
      uploadedAt: '2026-12-13T09:18:00.000Z'
    }
  ];

  const consentRecords = [
    {
      id: 'con_01',
      userId: 'usr_merchant_ramesh',
      track: 'shop',
      consentType: 'shop_inventory_and_payment_signal',
      exclusionsAcknowledged: true,
      dataSharingAgreed: true,
      language: 'en',
      recordedAt: '2026-12-12T11:28:00.000Z'
    },
    {
      id: 'con_02',
      userId: 'usr_customer_lakshmi',
      track: 'family',
      consentType: 'family_waiting_period_and_policy_purchase',
      exclusionsAcknowledged: true,
      dataSharingAgreed: true,
      language: 'hi',
      recordedAt: '2026-10-02T14:14:00.000Z'
    }
  ];

  const momentPreferences = {
    usr_customer_lakshmi: {
      enabled: true,
      maxOffersPerWeek: 2,
      offersShownThisWeek: 1,
      ignoredStreak: 0,
      suppressMedicalDistress: true,
      categoriesEnabled: ['intercity_travel', 'electronics', 'two_wheeler_long_trip']
    }
  };

  const paymentOrders = [
    {
      id: 'pay_01',
      userId: 'usr_merchant_ramesh',
      gateway: 'simulation',
      gatewayOrderId: 'order_sim_ramesh_0481',
      gatewayPaymentId: 'pay_sim_ramesh_0481',
      amountInr: 1480,
      productId: 'prod_shop_ai',
      status: 'verified_with_partner',
      failureReason: null,
      createdAt: '2026-12-12T11:28:40.000Z'
    },
    {
      id: 'pay_02',
      userId: 'usr_customer_lakshmi',
      gateway: 'simulation',
      gatewayOrderId: 'order_sim_lakshmi_1177',
      gatewayPaymentId: 'pay_sim_lakshmi_1177',
      amountInr: 1199,
      productId: 'prod_family_bundle',
      status: 'verified_with_partner',
      failureReason: null,
      createdAt: '2026-10-02T14:14:30.000Z'
    }
  ];

  const auditLogs = [
    {
      id: 'aud_01',
      actorUserId: 'usr_merchant_ramesh',
      action: 'POLICY_ISSUED_AFTER_VERIFICATION',
      resourceType: 'policy',
      resourceId: 'pol_shop_ramesh_01',
      severity: 'info',
      details: { policyNumber: 'RK-SH-2612-0481', mode: 'simulation' },
      createdAt: '2026-12-12T11:29:00.000Z'
    },
    {
      id: 'aud_02',
      actorUserId: 'usr_customer_lakshmi',
      action: 'SAFEGUARD_DISTRESS_SUPPRESSED',
      resourceType: 'ai_recommendation',
      resourceId: 'rec_03',
      severity: 'info',
      details: { reason: 'Medical payment at City Hospital' },
      createdAt: '2026-12-15T19:20:04.000Z'
    },
    {
      id: 'aud_03',
      actorUserId: 'usr_merchant_anita',
      action: 'POSP_VERIFICATION_PENDING',
      resourceType: 'shop_profile',
      resourceId: 'shop_anita_elec',
      severity: 'warning',
      details: { shopName: 'Anita Mobile & Appliances', certificateId: 'POSP-PTM-2026-91044' },
      createdAt: '2026-12-15T16:10:00.000Z'
    },
    {
      id: 'aud_04',
      actorUserId: 'usr_customer_lakshmi',
      action: 'DUPLICATE_CLAIM_UPLOAD_BLOCKED',
      resourceType: 'claim',
      resourceId: 'clm_lakshmi_01',
      severity: 'alert',
      details: { note: 'Suspicious pattern check: repeated bill hash flagged for insurer review' },
      createdAt: '2026-12-15T20:05:00.000Z'
    }
  ];

  return {
    users,
    shopProfiles,
    insuranceProducts,
    policies,
    inventoryRecords,
    transactions,
    aiRecommendations,
    claims,
    claimDocuments,
    consentRecords,
    momentPreferences,
    paymentOrders,
    auditLogs
  };
}

module.exports = { createInitialSeed, hashPassword };
