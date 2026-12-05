import { QuoteRequest } from '../models/QuoteRequest.js';
import { Booking } from '../models/Booking.js';
import { Event } from '../models/Event.js';
import { sendQuotationEmails } from '../utils/mailer.js';
import { generateQuotationPDF } from '../utils/pdfGenerator.js';
import { calculateVersionFinancials, ensureEventVersions, syncEventToVersionState } from '../utils/quotationVersioning.js';

const buildQuoteEventSnapshot = (quote) => {
  const subEvents = [];
  const subEventList = [];
  if (quote.eventConfigs && typeof quote.eventConfigs === 'object') {
    Object.entries(quote.eventConfigs).forEach(([eventName, config]) => {
      const services = [];
      const versionServices = [];
      if (config?.services && typeof config.services === 'object') {
        Object.entries(config.services).forEach(([svcName, svcData]) => {
          const isObj = typeof svcData === 'object' && svcData !== null;
          const qty = isObj ? (Number(svcData.qty) || 0) : (Number(svcData) > 0 ? 1 : 0);
          const price = isObj ? (Number(svcData.price) || 0) : (Number(svcData) || 0);
          if (!isObj || qty > 0) {
            services.push({ name: svcName, price: price * (qty || 1) });
            versionServices.push({ name: svcName, price, quantity: qty || 1 });
          }
        });
      }
      subEvents.push({ name: eventName, services });
      subEventList.push({ name: eventName, services: versionServices });
    });
  }

  if (subEvents.length === 0 && Array.isArray(quote.selectedEvents) && quote.selectedEvents.length > 0) {
    quote.selectedEvents.forEach(evt => {
      subEvents.push({ name: evt, services: [] });
      subEventList.push({ name: evt, services: [] });
    });
  }

  const versionAddOns = [];
  if (quote.preWedding?.style && Number(quote.preWedding?.cost || 0) > 0) {
    versionAddOns.push({ name: `Pre-Wedding: ${quote.preWedding.style}`, price: Number(quote.preWedding.cost) });
  }
  if (quote.postProduction?.editing && Number(quote.postProduction?.cost || 0) > 0) {
    versionAddOns.push({ name: `Post-Production: ${quote.postProduction.editing}`, price: Number(quote.postProduction.cost) });
  }
  if (quote.album?.albumType && Number(quote.album?.cost || 0) > 0) {
    const sheetNote = quote.album.sheets > 0 ? ` (+${quote.album.sheets} Sheets)` : '';
    versionAddOns.push({ name: `Photo Album: ${quote.album.albumType}${sheetNote}`, price: Number(quote.album.cost) });
  }
  if (Array.isArray(quote.extraAlbums)) {
    quote.extraAlbums.forEach((ea, idx) => {
      if (Number(ea?.cost || 0) > 0) {
        versionAddOns.push({ name: `Extra Album #${idx + 1}: ${ea.albumType || 'Album'}`, price: Number(ea.cost) });
      }
    });
  }
  if (quote.addOns && typeof quote.addOns === 'object') {
    Object.values(quote.addOns).forEach(addon => {
      if (addon?.selected && Number(addon.cost || 0) > 0) {
        versionAddOns.push({ name: addon.name || 'Add-On', price: Number(addon.cost) });
      }
    });
  }

  const grossTotal = Number(quote.estimatedPrice || 0);
  const discountType = quote.discountType || 'amount';
  const discountValue = Math.max(0, Number(quote.discountValue || 0));
  let discountAmt = Math.max(0, Number(quote.discount || 0));
  if (discountType === 'percentage' && discountValue > 0 && grossTotal > 0) {
    discountAmt = Math.round((grossTotal * discountValue) / 100);
  } else if (discountAmt <= 0 && discountValue > 0) {
    discountAmt = discountValue;
  }
  if (grossTotal > 0 && discountAmt > grossTotal) {
    discountAmt = grossTotal;
  }
  const discountPct = discountType === 'percentage'
    ? discountValue
    : (grossTotal > 0 && discountAmt > 0 ? Math.round((discountAmt / grossTotal) * 10000) / 100 : 0);
  const netTotal = Math.max(0, grossTotal - discountAmt);

  return {
    subEvents,
    subEventList,
    versionAddOns,
    grossTotal,
    discountType,
    discountAmt,
    discountPct,
    netTotal
  };
};

const pickActiveOrAgreementVersion = (evt) => {
  if (!evt || !Array.isArray(evt.versions) || evt.versions.length === 0) return null;
  return (
    evt.versions.find(v => v.isAgreement || v.versionNumber === evt.agreementVersionNumber) ||
    evt.versions.find(v => v.versionNumber === evt.activeVersionNumber) ||
    evt.versions[evt.versions.length - 1]
  );
};

const findLinkedEventForQuote = async (quote) => {
  if (!quote) return null;
  let linkedEvent = null;
  if (quote.eventId) {
    linkedEvent = await Event.findById(quote.eventId);
  }
  if (!linkedEvent && quote._id) {
    linkedEvent = await Event.findOne({ quoteId: quote._id });
  }
  if (!linkedEvent && quote.phone) {
    const cleanPhone = String(quote.phone).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length === 10) {
      const candidates = await Event.find({ phone: new RegExp(`${cleanPhone}$`) });
      if (candidates.length === 1) linkedEvent = candidates[0];
    }
  }
  if (!linkedEvent && quote.customerName) {
    const nameTrimmed = String(quote.customerName).trim();
    if (nameTrimmed.length > 2) {
      linkedEvent = await Event.findOne({
        customerName: new RegExp(`^${nameTrimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      });
    }
  }
  return linkedEvent;
};

const enrichQuoteWithEventVersions = (quoteDoc, evt) => {
  const obj = typeof quoteDoc.toObject === 'function' ? quoteDoc.toObject() : { ...quoteDoc };
  if (!evt || !Array.isArray(evt.versions) || evt.versions.length === 0) return obj;

  const targetVer = pickActiveOrAgreementVersion(evt);
  if (!targetVer) return obj;

  const subEventNames = (targetVer.subEventList || []).map(se => se.name).filter(Boolean);
  const discType = targetVer.discountType || (Number(targetVer.discountPercentage || 0) > 0 && !(targetVer.discount > 0) ? 'percentage' : 'amount');
  const discAmt = Number(targetVer.discount || 0);
  const discPct = Number(targetVer.discountPercentage || 0);

  return {
    ...obj,
    eventId: evt._id,
    versions: evt.versions,
    activeVersionNumber: targetVer.versionNumber,
    activeQuotationNumber: targetVer.quotationNumber,
    agreementVersionNumber: evt.agreementVersionNumber || null,
    activeUniqueId: targetVer.isAgreement ? (targetVer.agreementId || targetVer.quotationId || '') : (targetVer.quotationId || ''),
    versionIds: evt.versions.flatMap(v => [v.quotationId, v.agreementId].filter(Boolean)),
    selectedEvents: subEventNames.length > 0 ? subEventNames : obj.selectedEvents,
    estimatedPrice: Number(targetVer.totalAmount || 0) || obj.estimatedPrice,
    discount: discAmt,
    discountType: discType,
    discountValue: discType === 'percentage' && discPct > 0 ? discPct : discAmt
  };
};

// Sync Quote updates/discounts into linked Event
export const syncQuoteFinancialsToLinkedEvent = async (quote, { discountOnly = false } = {}) => {
  try {
    if (!quote?._id) return null;
    const linkedEvent = await findLinkedEventForQuote(quote);
    if (!linkedEvent) return null;

    await ensureEventVersions(linkedEvent);
    if (quote._id && !linkedEvent.quoteId) {
      linkedEvent.quoteId = quote._id;
    }

    const paid = Number(linkedEvent.paidAmount || 0);

    if (discountOnly) {
      const targetVer = pickActiveOrAgreementVersion(linkedEvent);
      if (targetVer) {
        const baseTotal = Number(targetVer.totalAmount || 0) || Number(quote.estimatedPrice || 0);
        const discType = quote.discountType || 'amount';
        const discVal = Math.max(0, Number(quote.discountValue || 0));
        let calcDisc = discType === 'percentage'
          ? Math.round((baseTotal * discVal) / 100)
          : Math.max(0, Number(quote.discount ?? discVal) || 0);
        if (baseTotal > 0 && calcDisc > baseTotal) calcDisc = baseTotal;
        const calcPct = discType === 'percentage'
          ? discVal
          : (baseTotal > 0 && calcDisc > 0 ? Math.round((calcDisc / baseTotal) * 10000) / 100 : 0);

        targetVer.totalAmount = baseTotal;
        targetVer.discountType = discType;
        targetVer.discount = calcDisc;
        targetVer.discountPercentage = calcPct;

        const targetLabel = targetVer.isAgreement
          ? `Agreement ${targetVer.quotationNumber}`
          : `Quotation ${targetVer.quotationNumber}`;
        await syncEventToVersionState(linkedEvent, targetVer, {
          followUpNote: `Applied discount of ₹${calcDisc}${discType === 'percentage' ? ` (${calcPct}%)` : ''} to ${targetLabel}.`
        });
      }
      return linkedEvent;
    }

    const snap = buildQuoteEventSnapshot(quote);

    // Update Quotation 1 snapshot when editing the initial QuoteRequest directly
    if (Array.isArray(linkedEvent.versions) && linkedEvent.versions.length > 0) {
      const v1 = linkedEvent.versions[0];
      const v1Financials = calculateVersionFinancials({
        subEventList: snap.subEventList,
        deliverables: quote.deliverables || [],
        complimentries: quote.complimentaries || [],
        addOns: snap.versionAddOns,
        album: v1.album || { enabled: false, numberOfAlbums: 1, sheets: 0, pricePerSheet: 500 },
        totalAmount: snap.grossTotal,
        discountType: snap.discountType,
        discount: snap.discountAmt,
        discountPercentage: snap.discountPct,
        paidAmount: paid
      }, paid);

      v1.subEventList = v1Financials.subEventList;
      v1.deliverables = v1Financials.deliverables;
      v1.complimentries = v1Financials.complimentries;
      v1.addOns = v1Financials.addOns;
      v1.totalAmount = v1Financials.totalAmount;
      v1.discountType = v1Financials.discountType;
      v1.discount = v1Financials.discount;
      v1.discountPercentage = v1Financials.discountPercentage;
      v1.paidAmount = v1Financials.paidAmount;
      v1.pendingAmount = v1Financials.pendingAmount;
    }

    // Only update top-level event totals if Quotation 1 is currently active and no agreement override exists
    const isUsingV1 = (linkedEvent.activeVersionNumber || 1) === 1 && !linkedEvent.agreementVersionNumber;
    if (isUsingV1 && linkedEvent.versions?.[0]) {
      const v1 = linkedEvent.versions[0];
      const v1Net = Math.max(0, (v1.totalAmount || 0) - (v1.discount || 0));
      linkedEvent.subEvents = snap.subEvents;
      linkedEvent.deliverables = quote.deliverables || [];
      linkedEvent.complimentaries = quote.complimentaries || [];
      linkedEvent.totalAmount = v1.totalAmount;
      linkedEvent.discountType = v1.discountType;
      linkedEvent.discount = v1.discount;
      linkedEvent.discountAmount = v1.discount;
      linkedEvent.discountPercentage = v1.discountPercentage;
      linkedEvent.finalTotal = v1Net;
      linkedEvent.netPayable = v1Net;
      linkedEvent.pendingAmount = Math.max(0, v1Net - paid);
    }

    await linkedEvent.save();
    return linkedEvent;
  } catch (err) {
    console.warn('Could not sync quote financials to linked event:', err.message);
    return null;
  }
};

// Helper to automatically create/sync an Event in the Event collection when a quote is confirmed
export const syncQuoteToEvent = async (quote) => {
  try {
    let existingEvent = null;
    if (quote.eventId) {
      existingEvent = await Event.findById(quote.eventId);
    }
    if (!existingEvent && quote._id) {
      existingEvent = await Event.findOne({ quoteId: quote._id });
    }
    if (!existingEvent && quote.customerName) {
      existingEvent = await Event.findOne({
        customerName: quote.customerName,
        eventDate: quote.eventDate
      });
    }

    if (existingEvent) {
      await ensureEventVersions(existingEvent);
      // Preserve custom Agreement / multi-version revisions if already created on the linked Event
      if ((existingEvent.versions?.length || 0) > 1 || existingEvent.agreementVersionNumber) {
        existingEvent.status = 'CONFIRMED';
        if (quote._id && !existingEvent.quoteId) existingEvent.quoteId = quote._id;
        await existingEvent.save();
        return existingEvent;
      }

      const snap = buildQuoteEventSnapshot(quote);
      const paid = Number(existingEvent.paidAmount || 0);
      Object.assign(existingEvent, {
        eventName: `${quote.customerName || 'Client'}'s Event`,
        customerName: quote.customerName || 'Client',
        email: quote.email || '',
        phone: quote.phone || '',
        eventDate: quote.eventDate || null,
        location: quote.location || '',
        subEvents: snap.subEvents,
        deliverables: quote.deliverables || [],
        complimentaries: quote.complimentaries || [],
        totalAmount: snap.grossTotal,
        discountType: snap.discountType,
        discount: snap.discountAmt,
        discountAmount: snap.discountAmt,
        discountPercentage: snap.discountPct,
        finalTotal: snap.netTotal,
        netPayable: snap.netTotal,
        pendingAmount: Math.max(0, snap.netTotal - paid),
        status: 'CONFIRMED',
        notes: quote.notes || 'Auto-created from Confirmed Quote',
        quoteId: quote._id
      });
      await existingEvent.save();
      await syncQuoteFinancialsToLinkedEvent(quote);
      return existingEvent;
    }

    const snap = buildQuoteEventSnapshot(quote);
    const eventData = {
      eventName: `${quote.customerName || 'Client'}'s Event`,
      customerName: quote.customerName || 'Client',
      email: quote.email || '',
      phone: quote.phone || '',
      eventDate: quote.eventDate || null,
      location: quote.location || '',
      subEvents: snap.subEvents,
      deliverables: quote.deliverables || [],
      complimentaries: quote.complimentaries || [],
      totalAmount: snap.grossTotal,
      discountType: snap.discountType,
      discount: snap.discountAmt,
      discountAmount: snap.discountAmt,
      discountPercentage: snap.discountPct,
      finalTotal: snap.netTotal,
      netPayable: snap.netTotal,
      pendingAmount: snap.netTotal,
      status: 'CONFIRMED',
      notes: quote.notes || 'Auto-created from Confirmed Quote',
      quoteId: quote._id
    };

    const newEvent = await Event.create(eventData);
    await ensureEventVersions(newEvent);
    return newEvent;
  } catch (err) {
    console.error('Failed to sync confirmed quote to event:', err);
  }
};

// @desc    Create new quote request & trigger emails
// @route   POST /api/bookings/quote
// @access  Public
export const createQuoteRequest = async (req, res) => {
  try {
    const { 
      customerName, 
      email, 
      phone, 
      eventDate, 
      location, 
      notes,
      selectedEvents,
      eventConfigs,
      preWedding,
      postProduction,
      album,
      extraAlbums,
      deliverables,
      complimentaries,
      addOns,
      appliedOffer,
      estimatedPrice,
      discountType = 'amount',
      discountValue = 0,
      discount,
      deliveryTimeline,
      terms,
      sendEmail = true
    } = req.body;

    const grossEstimate = Number(estimatedPrice || 0);
    const parsedDiscVal = Math.max(0, Number(discountValue) || 0);
    let calculatedDiscount = discount !== undefined ? Math.max(0, Number(discount) || 0) : 0;
    if (discountType === 'percentage' && parsedDiscVal > 0 && grossEstimate > 0) {
      calculatedDiscount = Math.round((grossEstimate * parsedDiscVal) / 100);
    } else if (discountType === 'amount' && parsedDiscVal > 0 && calculatedDiscount === 0) {
      calculatedDiscount = parsedDiscVal;
    }
    if (grossEstimate > 0 && calculatedDiscount > grossEstimate) {
      calculatedDiscount = grossEstimate;
    }

    // Create the quote request document
    const quote = await QuoteRequest.create({
      customerName,
      email,
      phone,
      eventDate,
      location,
      notes,
      selectedEvents,
      eventConfigs,
      preWedding,
      postProduction,
      album,
      extraAlbums: extraAlbums || [],
      deliverables: deliverables || [],
      complimentaries: complimentaries || [],
      addOns,
      appliedOffer,
      estimatedPrice: grossEstimate,
      discountType: ['amount', 'percentage'].includes(discountType) ? discountType : 'amount',
      discountValue: parsedDiscVal,
      discount: calculatedDiscount,
      deliveryTimeline,
      terms: terms || [
        "We truly look forward to being part of your special celebration.",
        "To ensure everything goes smoothly, we kindly request your support on the following:",
        "For complete RAW and edited footage handover, we kindly request you to provide two new external hard disks.",
        "This is purely for safety purposes. Since electronic devices can sometimes fail unexpectedly, we prefer maintaining a backup copy to ensure your wedding memories remain completely secure.",
        "Your wedding emotions and once-in-a-lifetime moments are priceless, and we believe taking this extra precaution is the best way to protect them for years to come.",
        "All data will be carefully transferred and handed over safely to you.",
        "To confirm the booking and block our team's dates, a 20% advance of the total budget is required. This helps us dedicate our complete availability exclusively for your event.",
        "After the pre-wedding shoot, 20% of the remaining payment will be cleared.",
        "Another 40% will be paid after the completion of all events.",
        "The final 20% will be paid after album and video delivery.",
        "Travel and food arrangements for our team during the Pre-Wedding shoot will be taken care of by the client.",
        "For wedding and other events, accommodation arrangements will be taken care of by the client.",
        "Our goal is to deliver your memories with care, clarity and commitment.",
        "We appreciate your understanding and cooperation in making this journey smooth and memorable for both of us.",
        "With gratitude,\nTeam Astitva creations"
      ],
      status: 'PENDING'
    });

    // Await email sending if requested
    if (sendEmail !== false && req.query.sendEmail !== 'false') {
      await sendQuotationEmails(quote);
    }

    res.status(201).json({ success: true, data: quote });
  } catch (error) {
    console.error('Create Quote Controller Error:', error);
    res.status(500).json({ success: false, message: 'Server Error. Please try again.' });
  }
};

// @desc    Get all quote requests (enriched with active Quotation/Agreement details and searchable IDs)
// @route   GET /api/bookings
// @access  Admin
export const getBookings = async (req, res) => {
  try {
    const [bookings, events] = await Promise.all([
      QuoteRequest.find().sort({ createdAt: -1 }),
      Event.find()
    ]);

    for (const evt of events) {
      await ensureEventVersions(evt);
    }

    const byEventId = new Map(events.map(e => [String(e._id), e]));
    const byQuoteId = new Map();
    const byPhone = new Map();
    const byName = new Map();

    events.forEach(e => {
      if (e.quoteId) byQuoteId.set(String(e.quoteId), e);
      const cleanPhone = String(e.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone.length === 10 && !byPhone.has(cleanPhone)) byPhone.set(cleanPhone, e);
      const normName = String(e.customerName || '').trim().toLowerCase();
      if (normName.length > 2 && !byName.has(normName)) byName.set(normName, e);
    });

    const enrichedBookings = bookings.map(b => {
      let matched = (b.eventId && byEventId.get(String(b.eventId))) || byQuoteId.get(String(b._id));
      if (!matched && b.phone) {
        const cleanPhone = String(b.phone).replace(/\D/g, '').slice(-10);
        if (cleanPhone.length === 10) matched = byPhone.get(cleanPhone);
      }
      if (!matched && b.customerName) {
        const normName = String(b.customerName).trim().toLowerCase();
        if (normName.length > 2) matched = byName.get(normName);
      }
      return enrichQuoteWithEventVersions(b, matched);
    });

    res.status(200).json(enrichedBookings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update quote request status
// @route   PATCH /api/bookings/:id
// @access  Admin
export const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await QuoteRequest.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Quote request not found' });

    // Find linked event if exists
    let linkedEvent = null;
    if (booking.eventId) {
      linkedEvent = await Event.findById(booking.eventId);
    }
    if (!linkedEvent) {
      linkedEvent = await Event.findOne({ quoteId: booking._id });
    }

    // Guard: Only confirm if an active agreement is established
    if (status === 'CONFIRMED') {
      const hasAgreement = Boolean(
        (booking.agreementVersionNumber && booking.agreementVersionNumber > 0) ||
        (Array.isArray(booking.versions) && booking.versions.some(v => v.isAgreement)) ||
        (linkedEvent && (
          (linkedEvent.agreementVersionNumber && linkedEvent.agreementVersionNumber > 0) ||
          (Array.isArray(linkedEvent.versions) && linkedEvent.versions.some(v => v.isAgreement))
        ))
      );

      if (!hasAgreement) {
        return res.status(400).json({
          success: false,
          requiresAgreement: true,
          message: 'make the final agreement to confirm'
        });
      }

      booking.status = 'CONFIRMED';
      await booking.save();
      await syncQuoteToEvent(booking);
      return res.status(200).json(booking);
    }

    booking.status = status;
    await booking.save();

    // If status changed to non-confirmed, also sync to linked event so it doesn't linger in Events
    if (linkedEvent && linkedEvent.status !== status) {
      linkedEvent.status = status;
      await linkedEvent.save();
    }

    res.status(200).json(booking);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete quote request
// @route   DELETE /api/bookings/:id
// @access  Admin
export const deleteBooking = async (req, res) => {
  try {
    const booking = await QuoteRequest.findByIdAndDelete(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Quote request not found' });
    res.status(200).json({ message: 'Quote request deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Generate and download Quote PDF
// @route   GET /api/bookings/:id/pdf
// @access  Public (so users can download it via link, and admin from portal)
export const getBookingPDF = async (req, res) => {
  try {
    const booking = await QuoteRequest.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Quote request not found' });
    }

    const pdfBuffer = await generateQuotationPDF(booking);
    
    const safeName = booking.customerName.replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Astitva_Creations_Proposal_${safeName}.pdf`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    
    return res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating PDF download:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate PDF' });
  }
};

// @desc    Apply administrative discount to active Agreement/Quotation & optionally trigger revised emails
// @route   PATCH /api/bookings/:id/discount
// @access  Admin
export const applyDiscount = async (req, res) => {
  try {
    const { discountType, discountValue, sendEmail = true } = req.body;

    if (!['amount', 'percentage'].includes(discountType)) {
      return res.status(400).json({ success: false, message: 'Invalid discount type' });
    }

    if (typeof discountValue !== 'number' || discountValue < 0) {
      return res.status(400).json({ success: false, message: 'Discount value must be a non-negative number' });
    }

    const booking = await QuoteRequest.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Quote request not found' });
    }

    const linkedEvent = await findLinkedEventForQuote(booking);
    let targetVer = null;
    let baseTotal = Number(booking.estimatedPrice || 0);

    if (linkedEvent) {
      await ensureEventVersions(linkedEvent);
      targetVer = pickActiveOrAgreementVersion(linkedEvent);
      if (targetVer && Number(targetVer.totalAmount || 0) > 0) {
        baseTotal = Number(targetVer.totalAmount);
      }
      if (!booking.eventId) booking.eventId = linkedEvent._id;
    }

    let calculatedDiscount = 0;
    if (discountType === 'percentage') {
      calculatedDiscount = Math.round((baseTotal * discountValue) / 100);
    } else {
      calculatedDiscount = discountValue;
    }

    if (calculatedDiscount > baseTotal) {
      return res.status(400).json({ success: false, message: 'Discount cannot exceed the estimated total' });
    }

    booking.estimatedPrice = baseTotal;
    if (targetVer?.subEventList?.length > 0) {
      const activeSubNames = targetVer.subEventList.map(se => se.name).filter(Boolean);
      if (activeSubNames.length > 0) booking.selectedEvents = activeSubNames;
    }
    booking.discountType = discountType;
    booking.discountValue = discountValue;
    booking.discount = calculatedDiscount;
    await booking.save();

    const updatedEvent = await syncQuoteFinancialsToLinkedEvent(booking, { discountOnly: true });

    // Trigger revised confirmation & notification emails only when requested
    if (sendEmail !== false) {
      sendQuotationEmails(booking);
    }

    const enrichedResponse = enrichQuoteWithEventVersions(booking, updatedEvent || linkedEvent);
    return res.status(200).json({ success: true, data: enrichedResponse });
  } catch (error) {
    console.error('Apply Discount Controller Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to apply discount' });
  }
};

// @desc    Update quote request entirely & trigger revised emails
// @route   PUT /api/bookings/:id
// @access  Admin
export const updateQuoteRequest = async (req, res) => {
  try {
    const { 
      customerName, 
      email, 
      phone, 
      eventDate, 
      location, 
      notes,
      selectedEvents,
      eventConfigs,
      preWedding,
      postProduction,
      album,
      extraAlbums,
      deliverables,
      complimentaries,
      addOns,
      estimatedPrice,
      deliveryTimeline,
      terms,
      status,
      discountType,
      discountValue,
      sendEmail = true
    } = req.body;

    const booking = await QuoteRequest.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Quote request not found' });
    }

    // Update fields
    if (customerName !== undefined) booking.customerName = customerName;
    if (email !== undefined) booking.email = email;
    if (phone !== undefined) booking.phone = phone;
    if (eventDate !== undefined) booking.eventDate = eventDate;
    if (location !== undefined) booking.location = location;
    if (notes !== undefined) booking.notes = notes;
    if (selectedEvents !== undefined) booking.selectedEvents = selectedEvents;
    if (eventConfigs !== undefined) booking.eventConfigs = eventConfigs;
    if (preWedding !== undefined) booking.preWedding = preWedding;
    if (postProduction !== undefined) booking.postProduction = postProduction;
    if (album !== undefined) booking.album = album;
    if (extraAlbums !== undefined) booking.extraAlbums = extraAlbums;
    if (deliverables !== undefined) booking.deliverables = deliverables;
    if (complimentaries !== undefined) booking.complimentaries = complimentaries;
    if (addOns !== undefined) booking.addOns = addOns;
    if (estimatedPrice !== undefined) booking.estimatedPrice = estimatedPrice;
    if (deliveryTimeline !== undefined) booking.deliveryTimeline = deliveryTimeline;
    if (terms !== undefined) booking.terms = terms;
    if (status !== undefined) booking.status = status;

    // Recalculate discount if provided or if estimatedPrice changed
    const finalDiscountType = discountType !== undefined ? discountType : booking.discountType;
    const finalDiscountValue = discountValue !== undefined ? discountValue : booking.discountValue;

    if (finalDiscountType && finalDiscountValue !== undefined) {
      let calculatedDiscount = 0;
      if (finalDiscountType === 'percentage') {
        calculatedDiscount = Math.round((booking.estimatedPrice * finalDiscountValue) / 100);
      } else {
        calculatedDiscount = finalDiscountValue;
      }
      booking.discountType = finalDiscountType;
      booking.discountValue = finalDiscountValue;
      booking.discount = Math.min(calculatedDiscount, booking.estimatedPrice);
    }

    // Mark Mixed types as modified
    booking.markModified('eventConfigs');
    booking.markModified('addOns');
    booking.markModified('extraAlbums');
    booking.markModified('deliverables');
    booking.markModified('complimentaries');

    await booking.save();

    // Auto-sync Event & Booking if confirmed
    if (status === 'CONFIRMED') {
      await syncQuoteToEvent(booking);
      try {
        const existingBooking = await Booking.findOne({ email: booking.email, eventDate: booking.eventDate });
        if (!existingBooking) {
          await Booking.create({
            customerName: booking.customerName,
            email: booking.email,
            phone: booking.phone,
            eventDate: booking.eventDate || null,
            location: booking.location || 'TBD',
            duration: 'Full Day', // Default assumption
            estimatedPrice: booking.estimatedPrice || 0,
            status: 'PENDING',
            notes: `Auto-generated from Confirmed Quote. Notes: ${booking.notes || ''}`
          });
        }
      } catch (err) {
        console.error('Failed to auto-create booking for quote:', err);
      }
    } else {
      await syncQuoteFinancialsToLinkedEvent(booking);
    }

    // Trigger revised confirmation & notification emails with the new PDF attached if requested
    if (sendEmail !== false && req.query.sendEmail !== 'false') {
      sendQuotationEmails(booking);
    }

    return res.status(200).json({ success: true, data: booking });
  } catch (error) {
    console.error('Update Quote Request Controller Error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update quote request' });
  }
};

// @desc    Generate and download Quote PDF Preview (without saving to database)
// @route   POST /api/bookings/pdf-preview
// @access  Public
export const getBookingPDFPreview = async (req, res) => {
  try {
    const quoteData = req.body;
    
    // Default terms and conditions if not provided
    if (!quoteData.terms) {
      quoteData.terms = [
        "We truly look forward to being part of your special celebration.",
        "To ensure everything goes smoothly, we kindly request your support on the following:",
        "For complete RAW and edited footage handover, we kindly request you to provide two new external hard disks.",
        "This is purely for safety purposes. Since electronic devices can sometimes fail unexpectedly, we prefer maintaining a backup copy to ensure your wedding memories remain completely secure.",
        "Your wedding emotions and once-in-a-lifetime moments are priceless, and we believe taking this extra precaution is the best way to protect them for years to come.",
        "All data will be carefully transferred and handed over safely to you.",
        "To confirm the booking and block our team's dates, a 20% advance of the total budget is required. This helps us dedicate our complete availability exclusively for your event.",
        "After the pre-wedding shoot, 20% of the remaining payment will be cleared.",
        "Another 40% will be paid after the completion of all events.",
        "The final 20% will be paid after album and video delivery.",
        "Travel and food arrangements for our team during the Pre-Wedding shoot will be taken care of by the client.",
        "For wedding and other events, accommodation arrangements will be taken care of by the client.",
        "Our goal is to deliver your memories with care, clarity and commitment.",
        "We appreciate your understanding and cooperation in making this journey smooth and memorable for both of us.",
        "With gratitude,\nTeam Astitva creations"
      ];
    }

    const pdfBuffer = await generateQuotationPDF(quoteData);
    
    const safeName = (quoteData.customerName || 'Proposal').replace(/[^a-zA-Z0-9]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Astitva_Creations_Proposal_${safeName}.pdf`);
    
    return res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating PDF preview:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate PDF preview' });
  }
};


