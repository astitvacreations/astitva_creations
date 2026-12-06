import PDFDocument from 'pdfkit';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const logoPath = path.resolve(__dirname, '../assets/logo.png');
const fontSeasons = path.resolve(__dirname, '../../../frontend/public/fonts/The Seasons Light.ttf');
const fontMontserrat = path.resolve(__dirname, '../../../frontend/public/fonts/montserrat.light.ttf');

/**
 * Resolve the live paid amount for an Event so PDFs always reflect updated payments.
 * Prefers `event.paidAmount` (maintained by both paymentController and updateEvent),
 * falling back to completed installment records or the version snapshot when needed.
 */
const resolveLivePaidAmount = (event, targetVersion = null) => {
  const payments = Array.isArray(event?.payments) ? event.payments : [];
  const completedPaymentsSum = payments
    .filter((p) => !p.status || p.status === 'Completed')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const directEventPaid = Number(event?.paidAmount || 0);
  const liveEventPaid = directEventPaid > 0 ? directEventPaid : completedPaymentsSum;
  if (liveEventPaid > 0) return liveEventPaid;
  if (targetVersion && Number(targetVersion.paidAmount || 0) > 0) {
    return Number(targetVersion.paidAmount || 0);
  }
  return 0;
};

const formatRs = (amount) => `Rs. ${(Number(amount) || 0).toLocaleString('en-IN')}/-`;

const formatPDFDate = (rawDate, createdAt = null) => {
  if (!rawDate) return 'N/A';
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return 'N/A';
  const createdTime = createdAt ? new Date(createdAt).getTime() : null;
  if (createdTime && Math.abs(d.getTime() - createdTime) < 15000) return 'N/A';
  return d.toLocaleDateString('en-GB').replace(/\//g, '-');
};

/**
 * Unified dark-luxury boxless studio PDF builder (Cover + Page 2+ Content + Shooting Approach/Terms + Back Cover).
 * Shared across Quotes, Events, Revisions, Agreements, Email attachments, and Invoices.
 */
const renderUnifiedStudioPDF = ({
  coverFooterText,
  mainHeaderTitle,
  dateLabel,
  docCreatedDate,
  subTitle,
  docNumberLabel,
  customerName,
  email,
  phone,
  eventName,
  shootDateDisplay,
  location,
  subEventList = [],
  album = null,
  addOns = [],
  deliverables = [],
  complimentaries = [],
  hasAlbumAdded = false,
  totalGross = 0,
  discountVal = 0,
  discountLabel = 'Discount:',
  finalNet = 0,
  paidVal = 0,
  pendingVal = 0,
  showPayments = true
}) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 50,
        size: 'A4',
        bufferPages: true
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      doc.registerFont('TheSeasons', fontSeasons);
      doc.registerFont('Montserrat', fontMontserrat);

      const COLOR_GOLD = '#B19247';
      const COLOR_BLACK = '#0B0B0B';
      const COLOR_CHARCOAL = '#222222';
      const COLOR_WHITE = '#FFFFFF';
      const COLOR_GRAY = '#888888';
      const COLOR_LIGHT_GRAY = '#141414';

      doc.rect(0, 0, doc.page.width, doc.page.height).fill(COLOR_BLACK);
      doc.on('pageAdded', () => {
        doc.rect(0, 0, doc.page.width, doc.page.height).fill(COLOR_BLACK);
      });

      const centerX = doc.page.width / 2;
      const centerY = doc.page.height / 2;

      // --- PAGE 1: COVER PAGE ---
      const logoWidth = 240;
      const logoHeight = 240;
      try {
        doc.image(logoPath, centerX - (logoWidth / 2), centerY - (logoHeight / 2) - 20, { width: logoWidth, height: logoHeight });
      } catch (err) {
        console.error('Error drawing cover logo image:', err);
      }

      doc.fillColor(COLOR_GOLD)
         .fontSize(10)
         .font('TheSeasons')
         .text(coverFooterText, 50, doc.page.height - 90, { align: 'center', width: doc.page.width - 100 });

      // --- PAGE 2: CONTENT ---
      doc.addPage();

      try {
        doc.image(logoPath, 50, 38, { width: 88, height: 88 });
      } catch (err) {
        console.error('Error drawing header logo image:', err);
      }

      const headerBlockW = 340;
      const headerBlockX = doc.page.width - 50 - headerBlockW;

      doc.fillColor(COLOR_GOLD)
         .fontSize(10.5)
         .font('TheSeasons')
         .text('Wedding Photography and Videography', headerBlockX, 40, { align: 'right', width: headerBlockW });

      doc.fillColor(COLOR_GOLD)
         .font('TheSeasons')
         .fontSize(22)
         .text(mainHeaderTitle, headerBlockX, 56, { align: 'right', width: headerBlockW });

      doc.fontSize(8.5)
         .font('Montserrat')
         .fillColor(COLOR_GRAY)
         .text(`${dateLabel} : ${docCreatedDate}`, headerBlockX, 88, { align: 'right', width: headerBlockW });

      const headerDividerY = 132;
      doc.moveTo(50, headerDividerY).lineTo(doc.page.width - 50, headerDividerY).lineWidth(0.5).stroke(COLOR_GOLD);

      // Subtitle strip
      const subtitleY = headerDividerY + 14;
      doc.fillColor(COLOR_GOLD)
         .fontSize(9)
         .font('Montserrat')
         .text(subTitle, 50, subtitleY, { characterSpacing: 0.5 });

      doc.fillColor(COLOR_GOLD)
         .fontSize(9)
         .font('Montserrat')
         .text(docNumberLabel, doc.page.width - 270, subtitleY, { align: 'right', width: 220 });

      // Client & Event Details blocks
      const coordsY = subtitleY + 22;
      const cardWidth = 238;
      const cardGap = 19;
      const rightCardX = 50 + cardWidth + cardGap;
      const cardPadX = 14;
      const cardTextW = cardWidth - cardPadX * 2;

      doc.font('Montserrat').fontSize(8.5);
      const clientLines = [
        { label: 'Name', value: customerName || 'Client' },
        { label: 'Email', value: email || 'N/A' },
        { label: 'Phone', value: phone || 'N/A' }
      ];
      const eventLines = [
        { label: 'Event', value: eventName || 'N/A' },
        { label: 'Date', value: shootDateDisplay || 'N/A' },
        { label: 'Location', value: location || 'Studio / On-Location' }
      ];

      const measureInfoBlock = (lines) =>
        lines.reduce((h, item) => h + doc.heightOfString(`${item.label}: ${item.value}`, { width: cardTextW }) + 5, 34);
      const cardsHeight = Math.max(82, measureInfoBlock(clientLines), measureInfoBlock(eventLines));

      doc.rect(50, coordsY, cardWidth, cardsHeight).fill(COLOR_LIGHT_GRAY);
      doc.fillColor(COLOR_GOLD).fontSize(8.5).font('Montserrat').text('CLIENT DETAILS', 50 + cardPadX, coordsY + 11);
      let cY = coordsY + 28;
      clientLines.forEach((item) => {
        const txt = `${item.label}: ${item.value}`;
        const h = doc.heightOfString(txt, { width: cardTextW });
        doc.fillColor(COLOR_WHITE).fontSize(8.5).font('Montserrat').text(txt, 50 + cardPadX, cY, { width: cardTextW });
        cY += h + 5;
      });

      doc.rect(rightCardX, coordsY, cardWidth, cardsHeight).fill(COLOR_LIGHT_GRAY);
      doc.fillColor(COLOR_GOLD).fontSize(8.5).font('Montserrat').text('EVENT DETAILS', rightCardX + cardPadX, coordsY + 11);
      let eY = coordsY + 28;
      eventLines.forEach((item) => {
        const txt = `${item.label}: ${item.value}`;
        const h = doc.heightOfString(txt, { width: cardTextW });
        doc.fillColor(COLOR_WHITE).fontSize(8.5).font('Montserrat').text(txt, rightCardX + cardPadX, eY, { width: cardTextW });
        eY += h + 5;
      });

      let currentY = coordsY + cardsHeight + 24;

      const checkPageBreak = (neededHeight) => {
        if (currentY + neededHeight > doc.page.height - 70) {
          doc.addPage();
          currentY = 50;
        }
      };

      // Services Rendered (open, boxless layout aligned to 50..545)
      checkPageBreak(40);
      doc.fillColor(COLOR_GOLD).fontSize(14).font('TheSeasons').text('SERVICES RENDERED', 50, currentY);
      currentY += 24;

      if (subEventList.length > 0) {
        subEventList.forEach((se) => {
          checkPageBreak(30);
          doc.fillColor(COLOR_GOLD)
             .fontSize(10.5)
             .font('Montserrat')
             .text(String(se.name || 'Event').toUpperCase(), 50, currentY, { width: 495 });
          currentY += 18;

          if (se.services && se.services.length > 0) {
            se.services.forEach((s) => {
              const qty = Number(s.quantity) > 1 ? ` (x${s.quantity})` : '';
              const labelText = `• ${s.name}${qty}`;
              doc.font('Montserrat').fontSize(9);
              const lineH = doc.heightOfString(labelText, { width: 365 });
              checkPageBreak(lineH + 8);
              doc.fillColor(COLOR_WHITE).text(labelText, 65, currentY, { width: 365 });
              const lineTotal = Number(s.price || 0) * (Number(s.quantity) || 1);
              doc.fillColor(COLOR_WHITE).text(formatRs(lineTotal), 440, currentY, { align: 'right', width: 105 });
              currentY += lineH + 7;
            });
          } else {
            checkPageBreak(18);
            doc.fillColor(COLOR_GRAY).fontSize(8.5).font('Montserrat')
               .text('• Included Package Coverage', 65, currentY, { width: 365 });
            doc.text('Included', 440, currentY, { align: 'right', width: 105 });
            currentY += 16;
          }
          currentY += 8;
        });
      } else {
        checkPageBreak(22);
        doc.fillColor(COLOR_WHITE).fontSize(9).font('Montserrat')
           .text('Standard Photography & Videography Coverage', 65, currentY, { width: 365 });
        doc.text(formatRs(totalGross || finalNet || 0), 440, currentY, { align: 'right', width: 105 });
        currentY += 22;
      }

      if (album?.enabled) {
        checkPageBreak(36);
        currentY += 4;
        doc.fillColor(COLOR_GOLD).fontSize(10.5).font('Montserrat').text('PHOTO ALBUM', 50, currentY);
        currentY += 18;
        const albCost = album.cost !== undefined
          ? Number(album.cost || 0)
          : (Number(album.sheets || 0) * Number(album.pricePerSheet || 500) * Math.max(1, Number(album.numberOfAlbums || 1)));
        const albText = album.label || `• ${album.numberOfAlbums || 1} Album(s) - ${album.sheets || 0} Sheets (@ Rs. ${album.pricePerSheet || 500}/sheet)`;
        doc.font('Montserrat').fontSize(9);
        const albH = doc.heightOfString(albText, { width: 365 });
        doc.fillColor(COLOR_WHITE).text(albText, 65, currentY, { width: 365 });
        doc.text(formatRs(albCost), 440, currentY, { align: 'right', width: 105 });
        currentY += albH + 10;
      }

      if (addOns.length > 0) {
        checkPageBreak(30);
        currentY += 4;
        doc.fillColor(COLOR_GOLD).fontSize(10.5).font('Montserrat').text('ADD-ONS & EXTRAS', 50, currentY);
        currentY += 18;
        addOns.forEach((a) => {
          const addText = `• ${a.name}`;
          doc.font('Montserrat').fontSize(9);
          const addH = doc.heightOfString(addText, { width: 365 });
          checkPageBreak(addH + 8);
          doc.fillColor(COLOR_WHITE).text(addText, 65, currentY, { width: 365 });
          doc.text(formatRs(a.price || 0), 440, currentY, { align: 'right', width: 105 });
          currentY += addH + 7;
        });
        currentY += 8;
      }

      if (deliverables.length > 0) {
        checkPageBreak(36);
        currentY += 6;
        doc.fillColor(COLOR_GOLD).fontSize(12).font('TheSeasons').text('DELIVERABLES', 50, currentY);
        currentY += 18;
        deliverables.forEach((item) => {
          const raw = typeof item === 'string' ? item : item.name;
          const clean = String(raw || '').replace(/^•\s*/, '').trim();
          if (!clean) return;
          const text = `• ${clean}`;
          doc.font('Montserrat').fontSize(9);
          const itemH = doc.heightOfString(text, { width: 480 });
          checkPageBreak(itemH + 6);
          doc.fillColor(COLOR_WHITE).text(text, 65, currentY, { width: 480 });
          currentY += itemH + 6;
        });
        currentY += 6;
      }

      if (complimentaries.length > 0) {
        checkPageBreak(36);
        currentY += 6;
        doc.fillColor(COLOR_GOLD).fontSize(12).font('TheSeasons').text('COMPLIMENTARIES', 50, currentY);
        currentY += 18;
        complimentaries.forEach((item) => {
          const raw = typeof item === 'string' ? item : item.name;
          const clean = String(raw || '').replace(/^•\s*/, '').trim();
          if (!clean) return;
          const text = `• ${clean}`;
          doc.font('Montserrat').fontSize(9);
          const itemH = doc.heightOfString(text, { width: 480 });
          checkPageBreak(itemH + 6);
          doc.fillColor(COLOR_WHITE).text(text, 65, currentY, { width: 480 });
          currentY += itemH + 6;
        });
        currentY += 6;
      }

      checkPageBreak(28);
      currentY += 6;
      doc.fillColor(COLOR_GOLD).fontSize(8.5).font('Montserrat');
      if (hasAlbumAdded) {
        doc.text('(* Note: if you want extra album , each sheet costs 500 rupees)', 50, currentY, { width: 495 });
      } else {
        doc.text('(* Note: If you want an album, it costs 500 rupees per each sheet.)', 50, currentY, { width: 495 });
      }
      currentY += 20;

      // Financials Divider & Open Aligned Summary
      const neededFinH = (discountVal > 0 ? 40 : 0) + (showPayments ? 90 : 48);
      checkPageBreak(neededFinH);
      currentY += 6;
      doc.moveTo(50, currentY).lineTo(doc.page.width - 50, currentY).lineWidth(0.5).stroke(COLOR_CHARCOAL);
      currentY += 16;

      const drawLedgerRow = (label, value, color = COLOR_WHITE, fontSize = 9.5, fontName = 'Montserrat') => {
        doc.fillColor(color).fontSize(fontSize).font(fontName).text(label, 315, currentY, { width: 120 });
        doc.text(value, 435, currentY, { align: 'right', width: 110 });
      };

      if (discountVal > 0) {
        drawLedgerRow('Gross Total:', formatRs(totalGross), COLOR_WHITE, 9.5);
        currentY += 18;
        drawLedgerRow(discountLabel, `- ${formatRs(discountVal)}`, COLOR_WHITE, 9.5);
        currentY += 18;
      }

      if (showPayments) {
        drawLedgerRow('Final Total:', formatRs(finalNet), COLOR_WHITE, 10);
        currentY += 20;
        drawLedgerRow('Paid Amount:', formatRs(paidVal), COLOR_WHITE, 10);
        currentY += 22;
        drawLedgerRow('Pending Amount:', formatRs(pendingVal), COLOR_GOLD, 12, 'TheSeasons');
      } else {
        drawLedgerRow('Final Total:', formatRs(finalNet), COLOR_GOLD, 12, 'TheSeasons');
      }

      // --- PAGE 3: TERMS & APPROACH ---
      doc.addPage();
      doc.fillColor(COLOR_GOLD).fontSize(18).font('TheSeasons').text('Our Shooting Approach', 50, 60, { align: 'center', width: 495 });
      doc.moveDown(1);
      doc.fillColor(COLOR_GOLD).fontSize(10).font('Montserrat');

      const approachText = [
        "We follow a storytelling style approach that focuses on real emotions, natural moments and ritual depth.",
        "Our photography captures genuine expressions and family reactions with clean and timeless framing.",
        "Our wedding films are crafted in documentary and cinematic formats, preserving real audio, emotional continuity and elegant visual storytelling.",
        "All deliverables are provided in high-resolution and 4K quality with professional color grading and sound design."
      ];
      approachText.forEach((p) => {
        doc.text(p, { align: 'center', lineGap: 5, paragraphGap: 10 });
      });

      doc.moveDown(1.5);
      doc.fillColor(COLOR_GOLD).fontSize(18).font('TheSeasons').text('Kindly Note', { align: 'center' });
      doc.moveDown(1);
      doc.fillColor(COLOR_GOLD).fontSize(10).font('Montserrat');

      const termsText = [
        "We truly look forward to being part of your special celebration.",
        "To ensure everything goes smoothly, we kindly request your support on the following:",
        "- For complete RAW and edited footage handover, we kindly request you to provide two new external hard disks.",
        "This is purely for safety purposes. Since electronic devices can sometimes fail unexpectedly, we prefer maintaining a backup copy to ensure your wedding memories remain completely secure.",
        "Your wedding emotions and once-in-a-lifetime moments are priceless, and we believe taking this extra precaution is the best way to protect them for years to come.",
        "All data will be carefully transferred and handed over safely to you.",
        "- To confirm the booking and block our team's dates, a 20% advance of the total budget is required. This helps us dedicate our complete availability exclusively for your event.",
        "- After the pre-wedding shoot, 20% of the remaining payment will be cleared.",
        "- Another 40% will be paid after the completion of all events.",
        "- The final 20% will be paid after album and video delivery.",
        "- Travel and food arrangements for our team during the Pre-Wedding shoot will be taken care of by the client.",
        "- For wedding and other events, accommodation arrangements will be taken care of by the client.",
        "Our goal is to deliver your memories with care, clarity and commitment.",
        "We appreciate your understanding and cooperation in making this journey smooth and memorable for both of us.",
        "With gratitude,"
      ];
      termsText.forEach((p) => {
        doc.text(p, { align: 'center', lineGap: 3, paragraphGap: 5 });
      });

      doc.moveDown(0.5);
      const signatureY = Math.min(doc.y, 750);
      doc.fillColor(COLOR_GOLD).fontSize(14).font('TheSeasons').text('Team', doc.page.width - 150, signatureY, { align: 'right', width: 100, lineBreak: false });
      doc.fontSize(22).font('TheSeasons').text('Astitva', doc.page.width - 150, signatureY + 14, { align: 'right', width: 100, lineBreak: false });

      // --- PAGE 4: BACK COVER ---
      doc.addPage();
      const p4CenterY = doc.page.height / 2;
      try {
        doc.image(logoPath, centerX - 120, p4CenterY - 140, { width: 240, height: 240 });
      } catch (err) {
        console.error('Error drawing back cover logo image:', err);
      }

      doc.fontSize(10).font('Montserrat').text('ANDHRA PRADESH', 100, p4CenterY + 130, { width: 180, align: 'center' });
      doc.text('TELANGANA', doc.page.width - 280, p4CenterY + 130, { width: 180, align: 'center' });

      doc.fillColor(COLOR_GOLD).fontSize(14).font('TheSeasons').text('Contact details', 50, p4CenterY + 175, { align: 'center', width: 495 })
         .moveDown(0.4)
         .fontSize(9)
         .font('Montserrat')
         .text('Phone : +919182028835', { align: 'center' })
         .text('Email: official@astitvacreations.com', { align: 'center' })
         .moveDown(0.8)
         .text('www.astitvacreations.com', { align: 'center' });

      doc.switchToPage(0);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

/**
 * Generates a PDF proposal for a QuoteRequest using the unified dark-luxury layout.
 * @param {Object} quote - The QuoteRequest document from MongoDB
 * @returns {Promise<Buffer>} - Resolves to a PDF file Buffer
 */
export const generateQuotationPDF = (quote) => {
  const events = quote.selectedEvents || [];
  const configs = quote.eventConfigs || {};

  const subEventList = events.map((evt) => {
    const config = configs[evt] || {};
    const duration = config.duration || 'Half Day';
    const subOption = config.option || config.haldiOption || config.godumraiOption || '';
    const headerTitle = `${evt.toUpperCase()} (${duration.toUpperCase()})${subOption ? ` - ${subOption.toUpperCase()}` : ''}`;
    const servicesObj = config.services || {};
    const services = [];

    Object.keys(servicesObj).forEach((sName) => {
      const svcDetail = servicesObj[sName];
      let qty = 1;
      let price = 0;
      if (typeof svcDetail === 'object' && svcDetail !== null) {
        qty = svcDetail.qty || 0;
        price = svcDetail.price || 0;
      } else if (typeof svcDetail === 'number') {
        qty = svcDetail;
      }
      if (qty > 0) {
        services.push({ name: sName, price, quantity: qty });
      }
    });

    return { name: headerTitle, services };
  });

  const addOns = [];
  if (quote.preWedding?.style) {
    addOns.push({ name: `Pre-Wedding Shoot Style: ${quote.preWedding.style}`, price: Number(quote.preWedding.cost || 0) });
  }

  const postDeliverables = [];
  if (quote.postProduction?.editing) {
    addOns.push({ name: `Film Post-Production Editing: ${quote.postProduction.editing}`, price: Number(quote.postProduction.cost || 0) });
    const editingStr = quote.postProduction.editing.toLowerCase();
    if (editingStr.includes('documentary') || editingStr.includes('netflix')) {
      postDeliverables.push('A 15 to 20-minute cinematic wedding documentary crafted in a Netflix-style storytelling format.');
      postDeliverables.push('Standard Wedding Film: Full-length wedding archive with simple, clean edits.');
      postDeliverables.push('Wedding Highlights Film: Creative cinematic montage capturing core emotional landmarks.');
      postDeliverables.push('Promo Cut: Energetic, short, social-media-ready teaser.');
      postDeliverables.push('Traditional Video: Complete chronologically archived coverage.');
    } else if (editingStr.includes('standard')) {
      postDeliverables.push('Standard Wedding Film: Full-length wedding archive with simple, clean edits.');
      postDeliverables.push('Wedding Highlights Film: Creative cinematic montage capturing core emotional landmarks.');
      postDeliverables.push('Promo Cut: Energetic, short, social-media-ready teaser.');
      postDeliverables.push('Traditional Video: Complete chronologically archived coverage.');
    }
  }

  const complimentariesAuto = [];
  let album = null;
  if (quote.album?.albumType) {
    const totalSheetsText = quote.album.sheets ? ` + ${quote.album.sheets} Additional Sheets` : '';
    album = {
      enabled: true,
      label: `• Luxury Print Album: ${quote.album.albumType}${totalSheetsText}`,
      cost: Number(quote.album.cost || 0)
    };
    const albumStr = quote.album.albumType.toLowerCase();
    if (albumStr.includes('premium')) {
      complimentariesAuto.push('Table Photo Calendar', 'Pocket Album', 'Premium Acrylic Photo Frame');
    } else if (albumStr.includes('standard')) {
      complimentariesAuto.push('Wall Photo Calendar', 'Photo Frame');
    } else if (albumStr.includes('basic')) {
      complimentariesAuto.push('Wall Photo Calendar');
    }
  }

  if (Array.isArray(quote.extraAlbums) && quote.extraAlbums.length > 0) {
    quote.extraAlbums.forEach((extra, idx) => {
      if (extra && extra.albumType) {
        const totalSheetsText = extra.sheets ? ` + ${extra.sheets} Additional Sheets` : '';
        addOns.push({
          name: `Extra Photo Album (${idx + 1}): ${extra.albumType}${totalSheetsText}`,
          price: Number(extra.cost || 0)
        });
      }
    });
  }

  if (quote.addOns && typeof quote.addOns === 'object') {
    Object.values(quote.addOns).forEach((addon) => {
      if (addon?.selected) {
        addOns.push({ name: addon.name, price: Number(addon.cost || 0) });
      }
    });
  }

  const deliverables = Array.isArray(quote.deliverables) && quote.deliverables.length > 0
    ? quote.deliverables
    : postDeliverables;
  const complimentaries = Array.isArray(quote.complimentaries) && quote.complimentaries.length > 0
    ? quote.complimentaries
    : [...new Set(complimentariesAuto)];

  const hasAlbumAdded = Boolean(
    quote.album?.albumType ||
    (quote.album?.cost && quote.album.cost > 0) ||
    Number(quote.album?.sheets || 0) > 0 ||
    (Array.isArray(quote.extraAlbums) && quote.extraAlbums.length > 0) ||
    deliverables.some(d => /album/i.test(typeof d === 'string' ? d : (d.name || ''))) ||
    (quote.eventConfigs && Object.values(quote.eventConfigs).some(cfg => cfg?.services && JSON.stringify(cfg.services).toLowerCase().includes('album')))
  );

  const baseEstimate = Number(quote.estimatedPrice || 0);
  const quoteDiscount = Number(quote.discount || 0) > 0
    ? Number(quote.discount)
    : (quote.discountType === 'percentage' && Number(quote.discountValue || 0) > 0
        ? Math.round((baseEstimate * Number(quote.discountValue)) / 100)
        : Number(quote.discountValue || 0));
  const discountLabel = quote.discountType === 'percentage' && Number(quote.discountValue || 0) > 0
    ? `Discount (${quote.discountValue}%):`
    : 'Discount:';
  const finalNet = Math.max(0, baseEstimate - quoteDiscount);

  const quotationNum = quote.quotationNumber || (quote.leadId ? `QTN-${quote.leadId.toUpperCase()}` : (quote._id ? `QTN-${quote._id.toString().slice(-6).toUpperCase()}` : 'QTN-1'));
  const eventDisplay = events.length > 0
    ? events.join(', ')
    : `${quote.customerName || 'Client'}'s Event`;

  return renderUnifiedStudioPDF({
    coverFooterText: 'Premium Photography & Cinematic Films Quotation',
    mainHeaderTitle: 'QUOTATION',
    dateLabel: 'Quotation Date',
    docCreatedDate: formatPDFDate(quote.createdAt || new Date()),
    subTitle: 'CUSTOM QUOTATION PROPOSAL',
    docNumberLabel: `Quotation #: ${quotationNum}`,
    customerName: quote.customerName || 'Client',
    email: quote.email || 'N/A',
    phone: quote.phone || 'N/A',
    eventName: eventDisplay,
    shootDateDisplay: formatPDFDate(quote.eventDate, quote.createdAt),
    location: quote.location || 'Studio / On-Location',
    subEventList,
    album,
    addOns,
    deliverables,
    complimentaries,
    hasAlbumAdded,
    totalGross: baseEstimate,
    discountVal: quoteDiscount,
    discountLabel,
    finalNet,
    paidVal: 0,
    pendingVal: finalNet,
    showPayments: false
  });
};

/**
 * Generates an Event Invoice PDF using the unified dark-luxury format.
 */
export const generateEventInvoicePDF = async (event) => {
  const { pdfBuffer } = await generateEventQuotationPDF(event, null, { asInvoice: true });
  return pdfBuffer;
};

/**
 * Generates a dynamic quotation, agreement, or invoice PDF based on the target version.
 * Adheres strictly to the Single Agreement Rule, unified format, and live payment synchronization.
 */
export const generateEventQuotationPDF = async (event, versionParam = null, options = {}) => {
  // 1. Resolve Target Version
  let targetVersion = null;
  if (Array.isArray(event.versions) && event.versions.length > 0) {
    if (versionParam !== null && versionParam !== undefined && versionParam !== '') {
      const cleanParam = String(versionParam).replace(/^Q/i, '').trim();
      targetVersion = event.versions.find(
        v => String(v.versionNumber) === cleanParam || String(v.quotationNumber) === cleanParam
      );
    }
    if (!targetVersion && event.agreementVersionNumber) {
      targetVersion = event.versions.find(v => v.versionNumber === event.agreementVersionNumber);
    }
    if (!targetVersion && event.activeVersionNumber) {
      targetVersion = event.versions.find(v => v.versionNumber === event.activeVersionNumber);
    }
    if (!targetVersion) {
      targetVersion = event.versions[event.versions.length - 1];
    }
  }

  // Fallback if no version snapshot exists
  if (!targetVersion) {
    targetVersion = {
      versionNumber: 1,
      quotationNumber: '1',
      versionName: 'Quotation 1 (Initial Quote)',
      isAgreement: false,
      date: event.eventDate ? new Date(event.eventDate).toISOString().split('T')[0] : '',
      subEventList: (event.subEvents || []).map(se => ({
        name: se.name,
        services: (se.services || []).map(s => ({ name: s.name, price: s.price, quantity: s.quantity || 1 }))
      })),
      deliverables: (event.deliverables || []).map(d => ({ name: typeof d === 'string' ? d : d.name, price: 0 })),
      complimentries: (event.complimentaries || []).map(c => ({ name: typeof c === 'string' ? c : c.name, price: 0 })),
      addOns: [],
      album: { enabled: false, numberOfAlbums: 1, sheets: 0, pricePerSheet: 500 },
      totalAmount: Number(event.totalAmount) > 0 ? Number(event.totalAmount) : ((event.finalTotal || 0) + Number(event.discount || event.discountAmount || 0)),
      discount: Number(event.discount || event.discountAmount || 0),
      discountPercentage: Number(event.discountPercentage || 0),
      discountType: event.discountType || 'amount',
      paidAmount: event.paidAmount || 0,
      pendingAmount: Math.max(0, (event.netPayable || event.finalTotal || 0) - (event.paidAmount || 0))
    };
  }

  const isAgreement = Boolean(targetVersion.isAgreement);
  const versionTag = targetVersion.quotationNumber || String(targetVersion.versionNumber || '1');
  const isVersionedAgreement = isAgreement && versionTag && versionTag !== '1' && versionTag !== '1.0';
  const safeClient = String(event.customerName || 'Client').trim().replace(/[^a-zA-Z0-9]/g, '_');
  const safeEvent = String(event.eventName || 'Event').trim().replace(/[^a-zA-Z0-9]/g, '_');

  const filename = isAgreement
    ? (isVersionedAgreement
        ? `${safeClient}_${safeEvent}_Final_Agreement_v${versionTag}.pdf`
        : `${safeClient}_${safeEvent}_Agreement.pdf`)
    : `${safeClient}_${safeEvent}_Quotation_${versionTag}.pdf`;

  const docUniqueId = isAgreement
    ? (targetVersion.agreementId || targetVersion.quotationId || `AGR-${String(event._id || '').slice(-6).toUpperCase()}`)
    : (targetVersion.quotationId || `QTN-${String(event._id || '').slice(-6).toUpperCase()}`);

  const totalGross = Number(targetVersion.totalAmount || 0);
  const discountVal = Number(targetVersion.discount || 0);
  const finalNet = Math.max(0, totalGross - discountVal);
  const paidVal = resolveLivePaidAmount(event, targetVersion);
  const pendingVal = Math.max(0, finalNet - paidVal);
  const discountLabel = targetVersion.discountType === 'percentage' && targetVersion.discountPercentage > 0
    ? `Discount (${targetVersion.discountPercentage}%):`
    : 'Discount:';

  const deliverables = targetVersion.deliverables || [];
  const hasEventAlbumAdded = Boolean(
    targetVersion.album?.enabled ||
    (targetVersion.album?.cost && targetVersion.album.cost > 0) ||
    Number(targetVersion.album?.sheets || 0) > 0 ||
    (Array.isArray(deliverables) && deliverables.some(d => /album/i.test(typeof d === 'string' ? d : (d.name || ''))))
  );

  const shootDateDisplay = targetVersion.date
    ? formatPDFDate(targetVersion.date)
    : formatPDFDate(event.eventDate, event.createdAt);

  const docCreatedDate = targetVersion.createdAt
    ? formatPDFDate(targetVersion.createdAt)
    : (event.createdAt ? formatPDFDate(event.createdAt) : formatPDFDate(new Date()));

  const isInvoice = Boolean(options.asInvoice) && !isAgreement;
  const coverFooterText = isInvoice
    ? 'Premium Photography & Cinematic Films Event Invoice'
    : (isAgreement
        ? (isVersionedAgreement
            ? `Premium Photography & Cinematic Films Final Agreement (Version ${versionTag})`
            : 'Premium Photography & Cinematic Films Agreement')
        : `Premium Photography & Cinematic Films Quotation (Q ${versionTag})`);

  const pdfBuffer = await renderUnifiedStudioPDF({
    coverFooterText,
    mainHeaderTitle: isAgreement ? 'FINAL AGREEMENT' : (isInvoice ? 'EVENT INVOICE' : 'QUOTATION'),
    dateLabel: isAgreement ? 'Agreement Date' : (isInvoice ? 'Invoice Date' : 'Quotation Date'),
    docCreatedDate,
    subTitle: isAgreement ? 'FINALIZED SHOOT AGREEMENT' : (isInvoice ? 'EVENT INVOICE STATEMENT' : 'CUSTOM QUOTATION PROPOSAL'),
    docNumberLabel: `${isAgreement ? 'Agreement' : (isInvoice ? 'Invoice' : 'Quotation')} #: ${docUniqueId}`,
    customerName: event.customerName || 'Client',
    email: event.email || 'N/A',
    phone: event.phone || 'N/A',
    eventName: event.eventName || 'N/A',
    shootDateDisplay,
    location: event.location || 'Studio / On-Location',
    subEventList: targetVersion.subEventList || [],
    album: targetVersion.album || null,
    addOns: targetVersion.addOns || [],
    deliverables,
    complimentaries: targetVersion.complimentries || [],
    hasAlbumAdded: hasEventAlbumAdded,
    totalGross,
    discountVal,
    discountLabel,
    finalNet,
    paidVal,
    pendingVal,
    showPayments: true
  });

  return { pdfBuffer, filename, targetVersion, isAgreement };
};

/**
 * Dynamically generates a premium single-page digital PDF payment receipt
 * @param {Object} payment - The PaymentInstallment subdocument
 * @param {Object} event - The parent Event document
 * @param {Object} studioInfo - Studio metadata from Settings
 * @returns {Promise<Buffer>} - Resolves to PDF Buffer
 */
export const generatePaymentReceiptPDF = (payment, event, studioInfo = {}) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: 'A4',
        bufferPages: true
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      doc.registerFont('TheSeasons', fontSeasons);
      doc.registerFont('Montserrat', fontMontserrat);

      // 100% Logo Gold Color Theme (Warm Luxury Gold Palette matching studio identity)
      const COLOR_GOLD = '#B19247';        // Logo Primary Gold (Warm Royal Gold)
      const COLOR_GOLD_LIGHT = '#D8BE75';  // Bright Logo Gold for prominent values & amounts
      const COLOR_GOLD_MUTED = '#8E7336';  // Soft Gold for metadata labels & secondary text
      const COLOR_GOLD_BORDER = '#3D3115'; // Subtle Gold border for cards & rows
      const COLOR_GOLD_CARD = '#12100A';   // Subtle Dark Warm Gold Tint for Card Backgrounds
      const COLOR_BLACK = '#070707';       // Deep Obsidian Black Page Background

      // Background
      doc.rect(0, 0, doc.page.width, doc.page.height).fill(COLOR_BLACK);

      let currentY = 35;

      // --- 1. HEADER: Prominent Logo on Left + Studio Details on Right ---
      try {
        // Increased logo size from 55x55 to 80x80 for luxury brand presence
        doc.image(logoPath, 45, currentY - 5, { width: 80, height: 80 });
      } catch (e) {
        console.error('Receipt logo error:', e);
      }

      const studioName = studioInfo.studioName || 'ASTITVA CREATIONS';
      const headerRightWidth = 320;
      const headerRightX = doc.page.width - 45 - headerRightWidth;

      doc.fillColor(COLOR_GOLD).fontSize(17).font('TheSeasons').text(studioName, headerRightX, currentY + 2, { align: 'right', width: headerRightWidth });
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat')
         .text('Luxury Wedding & Event Cinematography', headerRightX, currentY + 24, { align: 'right', width: headerRightWidth });
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(8).font('Montserrat')
         .text(`Phone: ${studioInfo.whatsappNumber || '+91 91820 28835'} • Email: ${studioInfo.contactEmail || 'official@astitvacreations.com'}`, headerRightX, currentY + 38, { align: 'right', width: headerRightWidth })
         .text('Andhra Pradesh & Telangana, India • www.astitvacreations.com', headerRightX, currentY + 52, { align: 'right', width: headerRightWidth });

      currentY += 82;

      // Divider
      doc.moveTo(40, currentY).lineTo(doc.page.width - 40, currentY).lineWidth(0.75).stroke(COLOR_GOLD);
      currentY += 14;

      // Title Banner: Displays strictly "PAYMENT RECEIPT"
      doc.rect(40, currentY, doc.page.width - 80, 28).fill(COLOR_GOLD_CARD);
      doc.rect(40, currentY, doc.page.width - 80, 28).lineWidth(0.6).stroke(COLOR_GOLD_BORDER);
      doc.fillColor(COLOR_GOLD).fontSize(13.5).font('TheSeasons').text('PAYMENT RECEIPT', 40, currentY + 7, { align: 'center', width: doc.page.width - 80, characterSpacing: 1 });
      currentY += 38;

      // --- 2. METADATA CARDS: Left (Receipt & Staff) + Right (Mode, UPI & UTR) ---
      const cardWidth = (doc.page.width - 95) / 2;
      const cardHeight = 94;

      // Left Card: Receipt Info
      doc.rect(40, currentY, cardWidth, cardHeight).fill(COLOR_GOLD_CARD);
      doc.rect(40, currentY, cardWidth, cardHeight).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);

      const formattedDate = payment.date 
        ? new Date(payment.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
        : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('RECEIPT NUMBER', 50, currentY + 10);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(10).font('Montserrat').text(`#${payment.receiptNumber || 'N/A'}`, 50, currentY + 22);

      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('PAYMENT ID', 50, currentY + 38);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.paymentId || 'N/A', 50, currentY + 49);

      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('DATE & TIME', 50, currentY + 64);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(formattedDate, 50, currentY + 75);

      // Right Card: Payment Channel & Bank Reference
      const rightCardX = 40 + cardWidth + 15;
      doc.rect(rightCardX, currentY, cardWidth, cardHeight).fill(COLOR_GOLD_CARD);
      doc.rect(rightCardX, currentY, cardWidth, cardHeight).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);

      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('PAYMENT METHOD', rightCardX + 10, currentY + 10);
      doc.fillColor(COLOR_GOLD).fontSize(9.5).font('Montserrat').text(payment.paymentType || 'UPI', rightCardX + 10, currentY + 22);

      if (payment.paymentType === 'UPI') {
        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('DESTINATION STUDIO UPI', rightCardX + 10, currentY + 38);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.receiverUpiId || 'astitvacreations@okhdfcbank', rightCardX + 10, currentY + 49);

        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('BANK REFERENCE (UTR / TXN ID)', rightCardX + 10, currentY + 64);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.utrNumber || 'N/A', rightCardX + 10, currentY + 75);
      } else {
        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('TRANSACTION REFERENCE / UTR', rightCardX + 10, currentY + 38);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.utrNumber || 'N/A', rightCardX + 10, currentY + 49);

        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('VERIFIED & RECEIVED BY', rightCardX + 10, currentY + 64);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.receivedBy || 'Staff Member', rightCardX + 10, currentY + 75);
      }

      currentY += cardHeight + 15;

      // --- 3. CLIENT & EVENT DETAILS CARD ---
      const toTitleCase = (str) =>
        String(str || '')
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase());

      const versionsArr = Array.isArray(event.versions) ? event.versions : [];
      const activeVer =
        versionsArr.find((v) => v.isAgreement || v.versionNumber === event.agreementVersionNumber) ||
        versionsArr.find((v) => v.versionNumber === event.activeVersionNumber) ||
        versionsArr[versionsArr.length - 1] ||
        null;

      const linkedQuote = event.quoteId && typeof event.quoteId === 'object' ? event.quoteId : null;
      const rawSubNames = [];
      if (activeVer && Array.isArray(activeVer.subEventList) && activeVer.subEventList.length > 0) {
        activeVer.subEventList.forEach((se) => se?.name && rawSubNames.push(se.name));
      } else if (Array.isArray(event.subEvents) && event.subEvents.length > 0) {
        event.subEvents.forEach((se) => se?.name && rawSubNames.push(se.name));
      } else if (linkedQuote && Array.isArray(linkedQuote.selectedEvents) && linkedQuote.selectedEvents.length > 0) {
        linkedQuote.selectedEvents.forEach((n) => n && rawSubNames.push(n));
      }

      const uniqueSubNames = [...new Set(rawSubNames.map((n) => toTitleCase(String(n).trim())).filter(Boolean))];
      const genericEventPlaceholder = /'s Event$/i.test(String(event.eventName || '').trim());
      const receiptEventDisplay =
        uniqueSubNames.length > 0
          ? uniqueSubNames.slice(0, 3).join(', ')
          : (!genericEventPlaceholder && event.eventName ? event.eventName : 'Wedding');

      const candidateDates = [activeVer?.date, event.eventDate, linkedQuote?.eventDate];
      let shootDateStr = 'N/A';
      const createdTimeMs = event.createdAt ? new Date(event.createdAt).getTime() : null;
      for (const rawD of candidateDates) {
        if (!rawD) continue;
        const parsed = new Date(rawD);
        const isAutoDefault = createdTimeMs && Math.abs(parsed.getTime() - createdTimeMs) < 15000 && rawD === event.eventDate;
        if (!isNaN(parsed.getTime()) && !isAutoDefault) {
          shootDateStr = parsed.toLocaleDateString('en-GB').replace(/\//g, '-');
          break;
        }
      }

      doc.font('TheSeasons').fontSize(9.5);
      const eventOccasionH = doc.heightOfString(receiptEventDisplay, { width: 145 });
      const clientBoxHeight = Math.max(74, 54 + eventOccasionH);
      doc.rect(40, currentY, doc.page.width - 80, clientBoxHeight).fill(COLOR_GOLD_CARD);
      doc.rect(40, currentY, doc.page.width - 80, clientBoxHeight).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);

      const col1X = 55;
      const col2X = 200;
      const col3X = 360;

      // Client Name
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('CLIENT NAME', col1X, currentY + 10);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(9.5).font('Montserrat').text(event.customerName || 'Client', col1X, currentY + 22, { width: 130 });

      // Phone
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('PHONE NUMBER', col1X, currentY + 42);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(event.phone || 'N/A', col1X, currentY + 54);

      // Event Name (Ceremony / Event)
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('EVENT / OCCASION', col2X, currentY + 10);
      doc.fillColor(COLOR_GOLD).fontSize(9.5).font('TheSeasons').text(receiptEventDisplay, col2X, currentY + 22, { width: 145 });

      // Shoot Date
      const shootDateY = Math.max(currentY + 42, currentY + 24 + eventOccasionH + 6);
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('SHOOT DATE', col2X, shootDateY);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(shootDateStr, col2X, shootDateY + 12);

      // Receiver Officer
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('AUTHORIZED COLLECTOR', col3X, currentY + 10);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(9.5).font('Montserrat').text(payment.receivedBy || 'Studio Team', col3X, currentY + 22);

      // Destination Label
      if (payment.receiverAccountLabel) {
        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('ACCOUNT LABEL', col3X, currentY + 42);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8).font('Montserrat').text(payment.receiverAccountLabel, col3X, currentY + 54, { width: 150 });
      }

      currentY += clientBoxHeight + 18;

      // --- 4. FINANCIAL LEDGER STATEMENT ---
      doc.fillColor(COLOR_GOLD).fontSize(11).font('TheSeasons').text('ACCOUNT BALANCE STATEMENT', 40, currentY);
      currentY += 16;

      const discount = Number(event.discount || event.discountAmount || 0);
      const rawTotal = Number(event.totalAmount || 0);
      const rawFinal = Number(event.finalTotal || 0);
      const grossTotal = rawTotal > 0 ? rawTotal : (rawFinal > 0 ? rawFinal + discount : 0);
      const netPayable = event.netPayable !== undefined ? event.netPayable : Math.max(0, grossTotal - discount);
      const totalPaid = Number(event.paidAmount || 0);
      const pendingAmount = event.pendingAmount !== undefined ? event.pendingAmount : Math.max(0, netPayable - totalPaid);

      // Financial Rows Container
      const finBoxY = currentY;
      const finBoxHeight = discount > 0 ? 172 : 148;
      doc.rect(40, finBoxY, doc.page.width - 80, finBoxHeight).fill(COLOR_GOLD_CARD);
      doc.rect(40, finBoxY, doc.page.width - 80, finBoxHeight).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);

      const renderFinancialRow = (y, label, val, isHighlighted = false, color = COLOR_GOLD_LIGHT, drawDivider = true) => {
        doc.fillColor(COLOR_GOLD_MUTED).fontSize(9).font('Montserrat').text(label, 60, y);
        doc.fillColor(color).fontSize(isHighlighted ? 11 : 9.5).font('Montserrat')
           .text(val, doc.page.width - 200, y, { align: 'right', width: 140 });
        if (drawDivider) {
          doc.moveTo(55, y + 17).lineTo(doc.page.width - 55, y + 17).lineWidth(0.3).stroke(COLOR_GOLD_BORDER);
        }
      };

      let rowY = finBoxY + 10;
      renderFinancialRow(rowY, 'Gross Event / Package Value', `Rs. ${grossTotal.toLocaleString('en-IN')}`);
      rowY += 22;

      if (discount > 0) {
        renderFinancialRow(rowY, 'Special Discount / Waiver Applied', `- Rs. ${discount.toLocaleString('en-IN')}`, false, COLOR_GOLD);
        rowY += 22;
      }

      renderFinancialRow(rowY, 'Net Total Payable Fee', `Rs. ${netPayable.toLocaleString('en-IN')}`, true, COLOR_GOLD);
      rowY += 25;

      // Highlighted Amount Paid in this installment (100% Logo Gold Theme)
      doc.rect(50, rowY - 3, doc.page.width - 100, 22).fill('#241C09');
      doc.rect(50, rowY - 3, doc.page.width - 100, 22).lineWidth(0.6).stroke(COLOR_GOLD);
      doc.fillColor(COLOR_GOLD_LIGHT).fontSize(9.5).font('Montserrat').text('AMOUNT RECEIVED IN THIS INSTALLMENT', 60, rowY + 3);
      doc.fillColor(COLOR_GOLD).fontSize(11.5).font('Montserrat').text(`+ Rs. ${Number(payment.amount || 0).toLocaleString('en-IN')}`, doc.page.width - 200, rowY + 3, { align: 'right', width: 140 });
      rowY += 27;

      renderFinancialRow(rowY, 'Total Amount Paid To Date', `Rs. ${totalPaid.toLocaleString('en-IN')}`, false, COLOR_GOLD);
      rowY += 22;

      renderFinancialRow(rowY, 'Remaining Balance Outstanding', `Rs. ${pendingAmount.toLocaleString('en-IN')}`, true, COLOR_GOLD, false);

      currentY = finBoxY + finBoxHeight + 15;

      // Note if present
      if (payment.note) {
        doc.rect(40, currentY, doc.page.width - 80, 28).fill(COLOR_GOLD_CARD);
        doc.rect(40, currentY, doc.page.width - 80, 28).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);
        doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat').text('INSTALLMENT REMARKS / NOTES:', 50, currentY + 5);
        doc.fillColor(COLOR_GOLD_LIGHT).fontSize(8.5).font('Montserrat').text(payment.note, 50, currentY + 15, { width: doc.page.width - 100 });
        currentY += 36;
      }

      // --- 5. FOOTER & AUTHORIZED SIGNATURE ---
      const footerY = doc.page.height - 110;
      doc.moveTo(40, footerY).lineTo(doc.page.width - 40, footerY).lineWidth(0.5).stroke(COLOR_GOLD_BORDER);

      // Statement
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7.5).font('Montserrat')
         .text('• This document is an official electronic payment receipt issued by Astitva Creations.', 45, footerY + 12)
         .text('• All payments are reconciled against studio destination accounts and banking UTR records.', 45, footerY + 22)
         .text('• Thank you for trusting Astitva Creations with your memorable celebration.', 45, footerY + 32);

      // Signature Placeholder
      const sigX = doc.page.width - 180;
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(9).font('TheSeasons').text('For ASTITVA CREATIONS', sigX, footerY + 12, { align: 'right', width: 135 });
      doc.fillColor(COLOR_GOLD).fontSize(13).font('TheSeasons').text('Team Astitva', sigX, footerY + 30, { align: 'right', width: 135 });
      doc.fillColor(COLOR_GOLD_MUTED).fontSize(7).font('Montserrat').text('Authorized Accounts Seal', sigX, footerY + 46, { align: 'right', width: 135 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};
