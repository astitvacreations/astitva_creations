import { useState, useEffect } from 'react';
import { 
  X, 
  FileText, 
  Plus, 
  Check, 
  RotateCcw, 
  Award, 
  Download, 
  Send, 
  Calendar, 
  ChevronDown, 
  ChevronUp, 
  Clock, 
  AlertCircle,
  Sparkles,
  BookOpen,
  Trash2
} from 'lucide-react';
import { useSettingStore } from '../../../../store/settingStore';
import { usePricingStore } from '../../../../store/pricingStore';
import { useToastStore } from '../../../../store/toastStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function EventQuotationsModal({ isOpen, onClose, event, onRefresh, initialTab = 'history' }) {
  const { settings, fetchSettings, updateSettings } = useSettingStore();
  const { prices, fetchPrices } = usePricingStore();
  const { addToast } = useToastStore();

  const [eventData, setEventData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(initialTab || 'history'); // 'history' | 'new-revision' | 'audit'
  const [actionLoading, setActionLoading] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [expandedVersion, setExpandedVersion] = useState(null);
  const [predefinedServices, setPredefinedServices] = useState([]);

  // New Revision Form State
  const [revisionNote, setRevisionNote] = useState('');
  const [isAgreementRevision, setIsAgreementRevision] = useState(false);
  const [subEvents, setSubEvents] = useState([]);
  const [subEventDurations, setSubEventDurations] = useState({});
  const [selectedCategory, setSelectedCategory] = useState('WEDDING');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isAddingSubEvent, setIsAddingSubEvent] = useState(false);
  const [newSubEventName, setNewSubEventName] = useState('');
  const [addingServiceForEvt, setAddingServiceForEvt] = useState(null);
  const [newStandardServiceName, setNewStandardServiceName] = useState('');

  const [deliverables, setDeliverables] = useState([]);
  const [complimentaries, setComplimentaries] = useState([]);
  const [addOns, setAddOns] = useState([]);
  const [album, setAlbum] = useState({
    enabled: false,
    numberOfAlbums: 1,
    sheets: 30,
    pricePerSheet: 500
  });
  const [discountType, setDiscountType] = useState('amount'); // 'amount' | 'percentage'
  const [discountValue, setDiscountValue] = useState(0);

  const SERVICE_CATEGORIES = settings?.serviceCategories || {
    'WEDDING': [
      'WEDDING', 'ENGAGEMENT', 'HALDI', 'MEHENDI', 'SANGEET',
      'PELLIKODUKU', 'PELLIKUTURU', 'GODUMRAI', 'RECEPTION',
      'VRATHAM', 'COCKTAIL PARTY'
    ],
    'HALF SAREE': [
      'HALF SAREE CEREMONY', 'HALDI', 'MEHENDI', 'RECEPTION'
    ],
    'BABY SHOOT': [
      'PRE BABY SHOOT', 'POST BABY SHOOT', 'BABY SHOWER', 'FIRST BIRTHDAY'
    ]
  };

  const STANDARD_SERVICES = settings?.standardServices || [
    'Traditional Photography',
    'Candid Photography',
    'Traditional Videography',
    'Cinematic Video',
    'Drone',
    'FPV Drone',
    '360° VR Coverage'
  ];

  const getStandardPrice = (serviceName, duration = 'Half Day') => {
    const item = prices.find(p => p.serviceName === serviceName && p.category === 'Event Coverage');
    if (!item) {
      const fallbacks = {
        'Cinematic Video': { base: 14000, full: 26000 },
        'Traditional Videography': { base: 13000, full: 22000 },
        'Candid Photography': { base: 12500, full: 24000 },
        'Traditional Photography': { base: 8000, full: 16000 },
        'Drone': { base: 8000, full: 12000 },
        'FPV Drone': { base: 8000, full: 12000 },
        '360° VR Coverage': { base: 6000, full: 15000 }
      };
      const rate = fallbacks[serviceName];
      if (!rate) return 0;
      return duration === 'Full Day' ? rate.full : rate.base;
    }
    return duration === 'Full Day' ? (item.fullDayPrice || item.basePrice) : item.basePrice;
  };

  useEffect(() => {
    if (isOpen && event?._id) {
      if (initialTab) setActiveTab(initialTab);
      loadEventDetails();
      loadPredefinedServices();
      fetchSettings();
      fetchPrices();
    }
  }, [isOpen, event?._id, initialTab]);

  const loadEventDetails = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/events/${event._id}`, { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.success) {
        setEventData(data.data);
        populateRevisionDefaults(data.data);
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to load event details.' });
      }
    } catch (err) {
      console.error('Error fetching event details:', err);
      setFeedback({ type: 'error', text: 'Network error loading event quotations.' });
    } finally {
      setLoading(false);
    }
  };

  const loadPredefinedServices = async () => {
    try {
      const res = await fetch(`${API_URL}/events/predefined-services`, { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.success) {
        setPredefinedServices(data.data || []);
      }
    } catch (err) {
      console.warn('Could not load predefined services:', err);
    }
  };

  const populateRevisionDefaults = (ev, sourceVersion = null) => {
    if (!ev) return;
    const activeVerNum = ev.activeVersionNumber || 1;
    const activeVer = sourceVersion 
      || ev.versions?.find(v => v.versionNumber === activeVerNum) 
      || (ev.versions && ev.versions.length > 0 ? ev.versions[ev.versions.length - 1] : null);

    if (activeVer) {
      // Deep clone sub-events and services so user edits don't mutate previous snapshot
      const clonedSubEvents = (activeVer.subEventList || []).map(se => ({
        name: se.name,
        services: (se.services || []).map(s => ({
          name: s.name,
          price: Number(s.price || 0),
          quantity: Number(s.quantity) > 0 ? Number(s.quantity) : 1
        }))
      }));

      let resolvedSubEvents = clonedSubEvents;
      // If clonedSubEvents is empty, fall back to top-level event subEvents if available
      if (clonedSubEvents.length === 0 && Array.isArray(ev.subEvents) && ev.subEvents.length > 0) {
        resolvedSubEvents = ev.subEvents.map(se => ({
          name: se.name,
          services: (se.services || []).map(s => ({
            name: s.name,
            price: Number(s.price || 0),
            quantity: 1
          }))
        }));
      }
      setSubEvents(resolvedSubEvents);

      // Infer initial duration per sub-event cleanly without changing existing saved prices
      const inferredDurations = {};
      resolvedSubEvents.forEach(se => {
        const hasFullPrice = (se.services || []).some(s => {
          const half = getStandardPrice(s.name, 'Half Day');
          const full = getStandardPrice(s.name, 'Full Day');
          return full > 0 && full !== half && Number(s.price) === full;
        });
        inferredDurations[se.name] = hasFullPrice || se.name?.toUpperCase() === 'WEDDING' ? 'Full Day' : 'Half Day';
      });
      setSubEventDurations(inferredDurations);

      // Set primary category based on first sub-event if found in SERVICE_CATEGORIES
      const firstSubName = resolvedSubEvents[0]?.name;
      if (firstSubName) {
        const foundCat = Object.keys(SERVICE_CATEGORIES).find(c =>
          (SERVICE_CATEGORIES[c] || []).includes(firstSubName)
        );
        if (foundCat) setSelectedCategory(foundCat);
      }

      setDeliverables(
        (activeVer.deliverables || []).map(d => ({
          name: typeof d === 'string' ? d : d.name,
          price: Number(d.price || 0)
        }))
      );
      setComplimentaries(
        (activeVer.complimentries || activeVer.complimentaries || []).map(c => ({
          name: typeof c === 'string' ? c : c.name,
          price: 0
        }))
      );
      setAddOns(
        (activeVer.addOns || []).map(a => ({
          name: typeof a === 'string' ? a : a.name,
          price: Number(a.price || 0)
        }))
      );
      setAlbum({
        enabled: Boolean(activeVer.album?.enabled),
        numberOfAlbums: Number(activeVer.album?.numberOfAlbums) || 1,
        sheets: Number(activeVer.album?.sheets) || 30,
        pricePerSheet: Number(activeVer.album?.pricePerSheet) || 500
      });
      const resolvedDiscType = activeVer.discountType
        || (activeVer.discountPercentage > 0 && !(activeVer.discount > 0) ? 'percentage' : 'amount');
      if (resolvedDiscType === 'percentage' && activeVer.discountPercentage > 0) {
        setDiscountType('percentage');
        setDiscountValue(activeVer.discountPercentage);
      } else {
        setDiscountType('amount');
        setDiscountValue(activeVer.discount || 0);
      }
    } else {
      // Fallback from top-level event fields
      const fallbackSubEvents = (ev.subEvents || []).map(se => ({
        name: se.name,
        services: (se.services || []).map(s => ({
          name: s.name,
          price: Number(s.price || 0),
          quantity: 1
        }))
      }));
      setSubEvents(fallbackSubEvents);
      const inferredDurations = {};
      fallbackSubEvents.forEach(se => {
        inferredDurations[se.name] = se.name?.toUpperCase() === 'WEDDING' ? 'Full Day' : 'Half Day';
      });
      setSubEventDurations(inferredDurations);
      setDeliverables((ev.deliverables || []).map(d => ({ name: typeof d === 'string' ? d : d.name, price: 0 })));
      setComplimentaries((ev.complimentaries || []).map(c => ({ name: typeof c === 'string' ? c : c.name, price: 0 })));
      setAddOns([]);
      setAlbum({ enabled: false, numberOfAlbums: 1, sheets: 30, pricePerSheet: 500 });
      const resolvedDiscType = ev.discountType
        || (ev.discountPercentage > 0 && !(ev.discountAmount || ev.discount) ? 'percentage' : 'amount');
      if (resolvedDiscType === 'percentage' && ev.discountPercentage > 0) {
        setDiscountType('percentage');
        setDiscountValue(ev.discountPercentage);
      } else {
        setDiscountType('amount');
        setDiscountValue(ev.discountAmount || ev.discount || 0);
      }
    }

    const hadAgreement = Boolean(ev.agreementVersionNumber);
    const existingAgreementCount = (ev.versions || []).filter(v => 
      v.isAgreement || (v.versionName && v.versionName.toLowerCase().includes('agreement'))
    ).length;
    const nextAgreementTag = `${Math.max(1, existingAgreementCount) + 1}.0`;

    setIsAgreementRevision(hadAgreement);
    if (hadAgreement) {
      setRevisionNote(`Added additional requirements (Final Agreement Version ${nextAgreementTag})`);
    } else {
      const nextNumber = (ev.versions?.length || 1) + 1;
      setRevisionNote(`Revision based on client request for Quotation ${nextNumber}`);
    }
  };

  // Live financial calculation for new revision builder
  const calculateDraftFinancials = () => {
    const servicesSum = subEvents.reduce((acc, se) => {
      return acc + (se.services || []).reduce((sAcc, s) => sAcc + (Number(s.price || 0) * (Number(s.quantity) || 1)), 0);
    }, 0);

    const deliverablesSum = deliverables.reduce((acc, d) => acc + Number(d.price || 0), 0);
    const addOnsSum = addOns.reduce((acc, a) => acc + Number(a.price || 0), 0);
    const albumCost = album.enabled ? (Number(album.sheets || 0) * Number(album.pricePerSheet || 500) * Math.max(1, Number(album.numberOfAlbums || 1))) : 0;

    const grossTotal = servicesSum + deliverablesSum + addOnsSum + albumCost;

    let discount = 0;
    let discountPercentage = 0;
    if (discountType === 'percentage') {
      discountPercentage = Number(discountValue || 0);
      discount = Math.round(grossTotal * (discountPercentage / 100));
    } else {
      discount = Number(discountValue || 0);
      discountPercentage = grossTotal > 0 ? Math.round((discount / grossTotal) * 100 * 10) / 10 : 0;
    }

    const netTotal = Math.max(0, grossTotal - discount);
    const currentPaid = Number(eventData?.paidAmount || 0);
    const pending = Math.max(0, netTotal - currentPaid);

    return { servicesSum, deliverablesSum, addOnsSum, albumCost, grossTotal, discount, discountPercentage, netTotal, pending };
  };

  // Actions
  const handleRestore = async (vNum) => {
    if (!window.confirm(`Switch active quotation to Quotation ${vNum}? This will update current active services and balances.`)) return;
    setActionLoading(`restore-${vNum}`);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/events/${event._id}/versions/${vNum}/restore`, {
        method: 'PUT',
        credentials: 'include'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', text: `Quotation ${vNum} is now the active quotation!` });
        await loadEventDetails();
        if (onRefresh) onRefresh();
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to restore quotation.' });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Error restoring quotation.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleAgreement = async (vNum, isCurrentlyAgreement) => {
    const actionText = isCurrentlyAgreement ? 'Remove Agreement status' : `Set Quotation ${vNum} as the Final Agreement`;
    if (!window.confirm(`${actionText}? Note: Exactly one quotation can be the active Agreement.`)) return;

    setActionLoading(`agreement-${vNum}`);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/events/${event._id}/versions/${vNum}/set-agreement`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ unset: isCurrentlyAgreement })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ 
          type: 'success', 
          text: isCurrentlyAgreement ? `Removed Agreement status.` : `Quotation ${vNum} finalized as Agreement!` 
        });
        await loadEventDetails();
        if (onRefresh) onRefresh();
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to update agreement status.' });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Error updating agreement status.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownloadVersionPDF = async (ver) => {
    setActionLoading(`pdf-${ver.versionNumber}`);
    try {
      const url = ver.isAgreement 
        ? `${API_URL}/events/${event._id}/agreement.pdf`
        : `${API_URL}/events/${event._id}/quotation-${ver.quotationNumber || ver.versionNumber}.pdf`;

      window.open(url, '_blank');
    } catch (err) {
      console.error(err);
      alert('Failed to download PDF.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendWhatsApp = async (vNum) => {
    const ver = eventData?.versions?.find(v => v.versionNumber === vNum);
    const label = ver?.isAgreement ? 'Final Agreement' : `Quotation ${ver?.quotationNumber || vNum}`;
    const targetPhone = eventData?.phone || '';

    if (!targetPhone) {
      alert('Event has no phone number recorded.');
      return;
    }

    if (!window.confirm(`Send official ${label} PDF to ${targetPhone} via WhatsApp?`)) return;

    setActionLoading(`whatsapp-${vNum}`);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/events/${event._id}/send-whatsapp-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ versionNumber: vNum })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', text: `WhatsApp ${label} dispatched successfully to ${targetPhone}!` });
        await loadEventDetails();
        if (onRefresh) onRefresh();
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to dispatch WhatsApp PDF.' });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Failed to send WhatsApp message.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateNewRevision = async (e) => {
    e.preventDefault();
    if (!revisionNote.trim()) {
      alert('Please provide a note or reason for this revision.');
      return;
    }

    setActionLoading('creating-revision');
    setFeedback(null);
    try {
      const financials = calculateDraftFinancials();
      const existingAgreementCount = (eventData?.versions || []).filter(v => 
        v.isAgreement || (v.versionName && v.versionName.toLowerCase().includes('agreement'))
      ).length;
      const agreementVerTag = `${Math.max(1, existingAgreementCount) + 1}.0`;
      const nextQuoteTag = isAgreementRevision ? agreementVerTag : String((eventData?.versions?.length || 0) + 1);
      const versionName = isAgreementRevision ? `Final Agreement Version ${nextQuoteTag}` : `Quotation ${nextQuoteTag}`;

      const payload = {
        note: revisionNote.trim(),
        subEventList: subEvents,
        deliverables,
        complimentries: complimentaries,
        addOns,
        album,
        discountType,
        discount: financials.discount,
        discountPercentage: financials.discountPercentage,
        isAgreement: Boolean(isAgreementRevision),
        quotationNumber: nextQuoteTag,
        versionName
      };

      const res = await fetch(`${API_URL}/events/${event._id}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', text: `Successfully created ${data.data?.versionName || versionName}!` });
        await loadEventDetails();
        setActiveTab('history');
        if (onRefresh) onRefresh();
      } else {
        setFeedback({ type: 'error', text: data.message || 'Failed to create revision.' });
      }
    } catch (err) {
      console.error(err);
      setFeedback({ type: 'error', text: 'Error creating revision.' });
    } finally {
      setActionLoading(null);
    }
  };

  // Sub-events & customizable services handlers
  const handleSaveCategory = async () => {
    const trimmed = newCategoryName.trim().toUpperCase();
    if (!trimmed) {
      addToast('Please enter a valid category name', 'error');
      return;
    }
    if (SERVICE_CATEGORIES[trimmed]) {
      addToast('Category already exists', 'error');
      return;
    }
    const updatedCategories = { ...SERVICE_CATEGORIES, [trimmed]: [] };
    try {
      await updateSettings({ ...settings, serviceCategories: updatedCategories });
      addToast(`Category "${trimmed}" added successfully`, 'success');
      setIsAddingCategory(false);
      setNewCategoryName('');
      setSelectedCategory(trimmed);
    } catch (err) {
      addToast('Failed to add category', 'error');
    }
  };

  const handleRemoveCategory = async (catToRemove) => {
    if (!window.confirm(`Are you sure you want to delete the category "${catToRemove}" and all its sub-events?`)) {
      return;
    }
    const updatedCategories = { ...SERVICE_CATEGORIES };
    delete updatedCategories[catToRemove];
    try {
      await updateSettings({ ...settings, serviceCategories: updatedCategories });
      addToast(`Category "${catToRemove}" removed successfully`, 'success');
      const nextCat = Object.keys(updatedCategories)[0] || '';
      if (selectedCategory === catToRemove) setSelectedCategory(nextCat);
      const removedEvts = SERVICE_CATEGORIES[catToRemove] || [];
      setSubEvents(prev => prev.filter(se => !removedEvts.includes(se.name)));
    } catch (err) {
      addToast('Failed to remove category', 'error');
    }
  };

  const handleSaveSubEvent = async () => {
    const trimmed = newSubEventName.trim().toUpperCase();
    if (!trimmed) {
      addToast('Please enter a valid sub-event name', 'error');
      return;
    }
    const currentList = SERVICE_CATEGORIES[selectedCategory] || [];
    if (!currentList.includes(trimmed)) {
      const updatedCategories = {
        ...SERVICE_CATEGORIES,
        [selectedCategory]: [...currentList, trimmed]
      };
      try {
        await updateSettings({ ...settings, serviceCategories: updatedCategories });
        addToast(`Sub-event "${trimmed}" added successfully`, 'success');
      } catch (err) {
        addToast('Failed to save sub-event to settings', 'error');
      }
    }
    // Automatically select it for this quotation if not already selected
    setSubEvents(prev => {
      if (prev.some(se => se.name === trimmed)) return prev;
      return [...prev, { name: trimmed, services: [] }];
    });
    setSubEventDurations(prev => ({
      ...prev,
      [trimmed]: prev[trimmed] || (trimmed === 'WEDDING' ? 'Full Day' : 'Half Day')
    }));
    setIsAddingSubEvent(false);
    setNewSubEventName('');
  };

  const handleRemoveSubEventFromSettings = async (evtToRemove) => {
    if (!window.confirm(`Are you sure you want to delete the sub-event "${evtToRemove}"?`)) {
      return;
    }
    const currentList = SERVICE_CATEGORIES[selectedCategory] || [];
    const updatedCategories = {
      ...SERVICE_CATEGORIES,
      [selectedCategory]: currentList.filter(e => e !== evtToRemove)
    };
    try {
      await updateSettings({ ...settings, serviceCategories: updatedCategories });
      addToast(`Sub-event "${evtToRemove}" removed successfully`, 'success');
      setSubEvents(prev => prev.filter(se => se.name !== evtToRemove));
    } catch (err) {
      addToast('Failed to remove sub-event', 'error');
    }
  };

  const handleToggleSubEventSelection = (evtName) => {
    const exists = subEvents.some(se => se.name === evtName);
    if (exists) {
      setSubEvents(prev => prev.filter(se => se.name !== evtName));
    } else {
      setSubEvents(prev => [...prev, { name: evtName, services: [] }]);
      setSubEventDurations(prev => ({
        ...prev,
        [evtName]: prev[evtName] || (evtName === 'WEDDING' ? 'Full Day' : 'Half Day')
      }));
    }
  };

  const handleSubEventDurationChange = (evtName, newDuration) => {
    const oldDuration = subEventDurations[evtName] || 'Half Day';
    if (oldDuration === newDuration) return;
    setSubEventDurations(prev => ({ ...prev, [evtName]: newDuration }));
    setSubEvents(prev => prev.map(se => {
      if (se.name !== evtName) return se;
      return {
        ...se,
        services: (se.services || []).map(s => {
          const oldStd = getStandardPrice(s.name, oldDuration);
          const newStd = getStandardPrice(s.name, newDuration);
          if (Number(s.price) === oldStd) {
            return { ...s, price: newStd };
          }
          return s;
        })
      };
    }));
  };

  const handleToggleServiceInSubEvent = (evtName, svcName, isChecked) => {
    const duration = subEventDurations[evtName] || 'Half Day';
    setSubEvents(prev => prev.map(se => {
      if (se.name !== evtName) return se;
      if (isChecked) {
        if ((se.services || []).some(s => s.name === svcName)) return se;
        return {
          ...se,
          services: [...(se.services || []), { name: svcName, price: getStandardPrice(svcName, duration), quantity: 1 }]
        };
      }
      return {
        ...se,
        services: (se.services || []).filter(s => s.name !== svcName)
      };
    }));
  };

  const handleServiceFieldChange = (evtName, svcName, field, val) => {
    const parsed = field === 'quantity' ? Math.max(1, parseInt(val) || 1) : Math.max(0, parseFloat(val) || 0);
    setSubEvents(prev => prev.map(se => {
      if (se.name !== evtName) return se;
      return {
        ...se,
        services: (se.services || []).map(s => (s.name === svcName ? { ...s, [field]: parsed } : s))
      };
    }));
  };

  const handleSaveStandardService = async (targetEvtName) => {
    const trimmed = newStandardServiceName.trim();
    if (!trimmed) {
      addToast('Please enter a valid service name', 'error');
      return;
    }
    if (!STANDARD_SERVICES.includes(trimmed)) {
      const updatedServices = [...STANDARD_SERVICES, trimmed];
      try {
        await updateSettings({ ...settings, standardServices: updatedServices });
        addToast(`Service "${trimmed}" added successfully`, 'success');
      } catch (err) {
        addToast('Failed to add service option', 'error');
        return;
      }
    }
    if (targetEvtName) {
      const duration = subEventDurations[targetEvtName] || 'Half Day';
      setSubEvents(prev => prev.map(se => {
        if (se.name !== targetEvtName) return se;
        if ((se.services || []).some(s => s.name === trimmed)) return se;
        return {
          ...se,
          services: [...(se.services || []), { name: trimmed, price: getStandardPrice(trimmed, duration), quantity: 1 }]
        };
      }));
    }
    setAddingServiceForEvt(null);
    setNewStandardServiceName('');
  };

  const handleRemoveServiceOption = async (evtName, svcToRemove) => {
    const isStandard = STANDARD_SERVICES.includes(svcToRemove);
    if (!isStandard) {
      // Custom service on this sub-event: remove directly from this sub-event
      setSubEvents(prev => prev.map(se => (
        se.name === evtName
          ? { ...se, services: (se.services || []).filter(s => s.name !== svcToRemove) }
          : se
      )));
      return;
    }
    if (!window.confirm(`Are you sure you want to delete "${svcToRemove}" from all sub-events?`)) {
      return;
    }
    const updatedServices = STANDARD_SERVICES.filter(s => s !== svcToRemove);
    try {
      await updateSettings({ ...settings, standardServices: updatedServices });
      addToast(`Service "${svcToRemove}" removed successfully`, 'success');
      setSubEvents(prev => prev.map(se => ({
        ...se,
        services: (se.services || []).filter(s => s.name !== svcToRemove)
      })));
    } catch (err) {
      addToast('Failed to remove service', 'error');
    }
  };

  const removeSubEvent = (idx) => {
    const list = [...subEvents];
    list.splice(idx, 1);
    setSubEvents(list);
  };

  const updateSubEventName = (idx, newName) => {
    const oldName = subEvents[idx]?.name;
    const list = [...subEvents];
    list[idx] = { ...list[idx], name: newName };
    setSubEvents(list);
    if (oldName && oldName !== newName) {
      setSubEventDurations(prev => {
        const next = { ...prev, [newName]: prev[oldName] || 'Half Day' };
        delete next[oldName];
        return next;
      });
    }
  };

  // Deliverables & Add-ons editor
  const addDeliverable = () => setDeliverables([...deliverables, { name: '', price: 0 }]);
  const removeDeliverable = (idx) => {
    const list = [...deliverables];
    list.splice(idx, 1);
    setDeliverables(list);
  };
  const updateDeliverable = (idx, field, val) => {
    const list = [...deliverables];
    list[idx][field] = field === 'price' ? Number(val) : val;
    setDeliverables(list);
  };

  const addAddOn = () => setAddOns([...addOns, { name: '', price: 10000 }]);
  const removeAddOn = (idx) => {
    const list = [...addOns];
    list.splice(idx, 1);
    setAddOns(list);
  };
  const updateAddOn = (idx, field, val) => {
    const list = [...addOns];
    list[idx][field] = field === 'price' ? Number(val) : val;
    setAddOns(list);
  };

  if (!isOpen) return null;

  const draftFinancials = calculateDraftFinancials();
  const versionsList = eventData?.versions || [];
  const nextVerNumber = versionsList.length + 1;
  const existingAgreementCount = (versionsList || []).filter(v => 
    v.isAgreement || (v.versionName && v.versionName.toLowerCase().includes('agreement'))
  ).length;
  const agreementVerTag = `${Math.max(1, existingAgreementCount) + 1}.0`;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 md:p-6 bg-black/85 backdrop-blur-md">
      <div className="bg-[#0c0c0e] border border-[#262626] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Top Header */}
        <div className="p-5 border-b border-[#222] bg-[#111] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="p-2 bg-[#d4af37]/10 text-[var(--color-gold)] border border-[var(--color-gold)]/20 rounded-lg">
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-xl font-heading font-bold text-white uppercase tracking-wider">
                  {eventData?.customerName || event?.customerName} — {eventData?.eventName || event?.eventName}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#888] mt-0.5">
                  <span>📅 {eventData?.eventDate ? new Date(eventData.eventDate).toLocaleDateString('en-IN') : 'Date TBD'}</span>
                  <span>•</span>
                  <span>📞 {eventData?.phone || 'No Phone'}</span>
                  <span>•</span>
                  <span>✉️ {eventData?.email || 'No Email'}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {eventData?.agreementVersionNumber ? (
              <span className="px-3 py-1 bg-green-950/80 border border-green-500/40 text-green-400 text-xs font-bold uppercase rounded-lg flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                Agreement: Quotation {eventData.agreementVersionNumber}
              </span>
            ) : (
              <span className="px-3 py-1 bg-[#1a1a1a] border border-[#333] text-[#d4af37] text-xs font-bold uppercase rounded-lg flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Active: Quotation {eventData?.activeQuotationNumber || '1'}
              </span>
            )}

            <button 
              onClick={onClose} 
              className="p-2 text-[#888] hover:text-white hover:bg-[#222] rounded-lg transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-4 sm:px-6 pt-3 border-b border-[#222] bg-[#0e0e10] overflow-x-auto no-scrollbar shrink-0">
          <button
            onClick={() => setActiveTab('history')}
            className={`px-3 sm:px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'history'
                ? 'border-[var(--color-gold)] text-[var(--color-gold)]'
                : 'border-transparent text-[#888] hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Quotation Revisions ({versionsList.length})
          </button>

          <button
            onClick={() => {
              populateRevisionDefaults(eventData);
              setActiveTab('new-revision');
            }}
            className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'new-revision'
                ? 'border-[var(--color-gold)] text-[var(--color-gold)]'
                : 'border-transparent text-[#888] hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5 text-green-400" />
            {isAgreementRevision ? `+ Add Requirements (Agreement v${agreementVerTag})` : `+ Create Quotation ${nextVerNumber}`}
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'audit'
                ? 'border-[var(--color-gold)] text-[var(--color-gold)]'
                : 'border-transparent text-[#888] hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Audit History ({eventData?.followUps?.length || 0})
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div className={`px-6 py-3 text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success' 
              ? 'bg-green-950/60 text-green-300 border-b border-green-800/40' 
              : 'bg-red-950/60 text-red-300 border-b border-red-800/40'
          }`}>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 text-center text-[#d4af37] font-semibold text-sm">
              Loading quotation snapshots...
            </div>
          ) : activeTab === 'history' ? (
            /* ============================================================ */
            /* TAB 1: QUOTATION REVISIONS TIMELINE                          */
            /* ============================================================ */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-2">
                <div>
                  <h4 className="text-sm font-heading font-bold text-white uppercase tracking-wider">
                    Progressive Quotations Timeline
                  </h4>
                  <p className="text-xs text-[#888]">
                    Immutable revision snapshots from Quotation 1 up to Final Agreement. Restore any quotation or finalize as Agreement.
                  </p>
                </div>
                <button
                  onClick={() => {
                    populateRevisionDefaults(eventData);
                    setActiveTab('new-revision');
                  }}
                  className="px-4 py-2 bg-[var(--color-gold)] hover:bg-[#c29d2b] text-black text-xs font-bold uppercase tracking-wider rounded-lg transition-colors flex items-center gap-1.5 shadow w-full sm:w-auto justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  New Revision (Quotation {nextVerNumber})
                </button>
              </div>

              {versionsList.length === 0 ? (
                <div className="py-12 text-center text-[#777] bg-[#121214] rounded-xl border border-[#222]">
                  No quotation snapshots found.
                </div>
              ) : (
                versionsList.slice().reverse().map((ver) => {
                  const isActive = ver.versionNumber === eventData?.activeVersionNumber;
                  const isAgreement = Boolean(ver.isAgreement);
                  const isExpanded = expandedVersion === ver.versionNumber;
                  const netAmount = Math.max(0, (ver.totalAmount || 0) - (ver.discount || 0));

                  return (
                    <div 
                      key={ver.versionNumber}
                      className={`rounded-xl border transition-all p-5 ${
                        isAgreement 
                          ? 'bg-[#0f1f14] border-green-500/50 shadow-lg shadow-green-950/30' 
                          : isActive 
                            ? 'bg-[#18160f] border-[var(--color-gold)]/50 shadow-lg shadow-amber-950/20' 
                            : 'bg-[#121214] border-[#222] hover:border-[#333]'
                      }`}
                    >
                      {/* Top Bar of Snapshot Card */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#222]/80">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                          <span className={`px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider font-mono ${
                            isAgreement
                              ? 'bg-green-500 text-black'
                              : isActive
                                ? 'bg-[var(--color-gold)] text-black'
                                : 'bg-[#222] text-white'
                          }`}>
                            Quotation {ver.quotationNumber || ver.versionNumber}
                          </span>

                          <span className="text-sm font-semibold text-white">
                            {ver.versionName || `Quotation ${ver.quotationNumber}`}
                          </span>

                          {isAgreement && (
                            <span className="px-2 py-0.5 bg-green-500/20 border border-green-500/40 text-green-400 text-[10px] font-bold uppercase tracking-wider rounded flex items-center gap-1">
                              <Award className="w-3 h-3" />
                              ★ Final Agreement
                            </span>
                          )}

                          {isActive && (
                            <span className="px-2 py-0.5 bg-[var(--color-gold)]/20 border border-[var(--color-gold)]/40 text-[var(--color-gold)] text-[10px] font-bold uppercase tracking-wider rounded">
                              Active Quote
                            </span>
                          )}

                          {ver.quotationId && (
                            <span className="px-2 py-0.5 bg-[#1a1a1a] border border-[#333] text-[#bbb] text-[10px] font-mono tracking-wider rounded" title="Unique Quotation ID">
                              {ver.quotationId}
                            </span>
                          )}

                          {isAgreement && ver.agreementId && (
                            <span className="px-2 py-0.5 bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono tracking-wider rounded" title="Unique Agreement ID">
                              {ver.agreementId}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#888]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Created {ver.createdAt ? new Date(ver.createdAt).toLocaleString('en-IN') : 'N/A'}</span>
                        </div>
                      </div>

                      {/* Revision Note */}
                      {ver.note && (
                        <div className="mt-3 text-xs text-[#ccc] bg-[#09090b] border border-[#222] rounded-lg p-2.5 flex items-start gap-2">
                          <span className="text-orange-400 font-bold shrink-0">Reason/Note:</span>
                          <span>{ver.note}</span>
                        </div>
                      )}

                      {/* Financial Metrics Summary */}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 my-4">
                        <div className="bg-[#09090b] p-3 rounded-lg border border-[#222]">
                          <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Gross Total</span>
                          <span className="text-base font-bold text-white">₹{ver.totalAmount?.toLocaleString('en-IN') || 0}</span>
                        </div>

                        <div className="bg-[#09090b] p-3 rounded-lg border border-[#222]">
                          <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Discount</span>
                          <span className="text-base font-bold text-orange-400">
                            ₹{ver.discount?.toLocaleString('en-IN') || 0} {ver.discountPercentage > 0 ? `(${ver.discountPercentage}%)` : ''}
                          </span>
                        </div>

                        <div className="bg-[#09090b] p-3 rounded-lg border border-[#222]">
                          <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Net Amount</span>
                          <span className="text-base font-bold text-[var(--color-gold)]">₹{netAmount.toLocaleString('en-IN')}</span>
                        </div>

                        <div className="bg-[#09090b] p-3 rounded-lg border border-[#222]">
                          <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Paid So Far</span>
                          <span className="text-base font-bold text-green-400">₹{ver.paidAmount?.toLocaleString('en-IN') || 0}</span>
                        </div>

                        <div className="bg-[#09090b] p-3 rounded-lg border border-[#222]">
                          <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Pending Balance</span>
                          <span className="text-base font-bold text-red-400">₹{ver.pendingAmount?.toLocaleString('en-IN') || 0}</span>
                        </div>
                      </div>

                      {/* Expandable Breakdown */}
                      <button
                        onClick={() => setExpandedVersion(isExpanded ? null : ver.versionNumber)}
                        className="text-xs text-[#888] hover:text-white flex items-center gap-1.5 font-bold mb-3 transition-colors"
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {isExpanded ? 'Hide Itemized Breakdown' : `View Services (${(ver.subEventList || []).reduce((acc, se) => acc + (se.services?.length || 0), 0)} items)`}
                      </button>

                      {isExpanded && (
                        <div className="bg-[#09090b] p-4 rounded-xl border border-[#222] mb-4 space-y-4 text-xs">
                          {/* Sub Events */}
                          <div>
                            <span className="text-[10px] font-bold text-[#888] uppercase tracking-wider block mb-2">Sub Events & Services</span>
                            <div className="space-y-2">
                              {(ver.subEventList || []).map((se, seIdx) => (
                                <div key={seIdx} className="bg-[#121214] p-3 rounded-lg border border-[#222]">
                                  <div className="font-bold text-white uppercase tracking-wider mb-1.5">{se.name}</div>
                                  <div className="space-y-1">
                                    {(se.services || []).map((s, sIdx) => (
                                      <div key={sIdx} className="flex justify-between items-center text-[#aaa]">
                                        <span>• {s.name} {s.quantity > 1 ? `(${s.quantity}x)` : ''}</span>
                                        <span className="font-mono text-white">₹{((Number(s.price) || 0) * (Number(s.quantity) || 1)).toLocaleString('en-IN')}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Album Details */}
                          {ver.album?.enabled && (
                            <div className="bg-[#121214] p-3 rounded-lg border border-[#222]">
                              <span className="text-[10px] font-bold text-[#888] uppercase tracking-wider block mb-1">Album Details</span>
                              <div className="flex justify-between items-center text-[#aaa]">
                                <span>{ver.album.numberOfAlbums || 1} Album(s) — {ver.album.sheets || 0} Sheets @ ₹{ver.album.pricePerSheet || 500}/sheet</span>
                                <span className="font-mono text-white">
                                  ₹{((ver.album.sheets || 0) * (ver.album.pricePerSheet || 500) * (ver.album.numberOfAlbums || 1)).toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Deliverables & Add-ons */}
                          {ver.deliverables?.length > 0 && (
                            <div className="bg-[#121214] p-3 rounded-lg border border-[#222]">
                              <span className="text-[10px] font-bold text-[#888] uppercase tracking-wider block mb-1">Deliverables</span>
                              <div className="flex flex-wrap gap-2">
                                {ver.deliverables.map((d, dIdx) => (
                                  <span key={dIdx} className="px-2 py-0.5 bg-[#1e1e24] text-[#ccc] rounded text-[11px]">
                                    {typeof d === 'string' ? d : d.name}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Action Buttons Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#222]">
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Restore Active Button */}
                          {!isActive && (
                            <button
                              onClick={() => handleRestore(ver.versionNumber)}
                              disabled={actionLoading === `restore-${ver.versionNumber}`}
                              className="px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-blue-400 border border-blue-500/30 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore as Active
                            </button>
                          )}

                          {/* Agreement Promotion / Revocation Button */}
                          <button
                            onClick={() => handleToggleAgreement(ver.versionNumber, isAgreement)}
                            disabled={actionLoading === `agreement-${ver.versionNumber}`}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                              isAgreement
                                ? 'bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-500/30'
                                : 'bg-green-950/80 hover:bg-green-900 text-green-300 border border-green-500/30'
                            }`}
                          >
                            <Award className="w-3.5 h-3.5" />
                            {isAgreement ? 'Revoke Agreement' : 'Set as Agreement'}
                          </button>

                          {/* Create Next Quotation based on this version */}
                          <button
                            type="button"
                            onClick={() => {
                              populateRevisionDefaults(eventData, ver);
                              setActiveTab('new-revision');
                            }}
                            className="px-3 py-1.5 bg-[#d4af37]/10 hover:bg-[#d4af37]/20 text-[var(--color-gold)] border border-[var(--color-gold)]/40 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                            title={`Create new quotation revision inheriting items from ${ver.versionName || `Quotation ${ver.versionNumber}`}`}
                          >
                            <Plus className="w-3.5 h-3.5 text-green-400" />
                            + Create Quotation {nextVerNumber} from this
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* PDF Download Button */}
                          <button
                            onClick={() => handleDownloadVersionPDF(ver)}
                            disabled={actionLoading === `pdf-${ver.versionNumber}`}
                            className="px-3 py-1.5 bg-[#222] hover:bg-[#2a2a2a] text-white border border-[#333] rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <Download className="w-3.5 h-3.5 text-orange-400" />
                            Download PDF
                          </button>

                          {/* WhatsApp Share Button */}
                          <button
                            onClick={() => handleSendWhatsApp(ver.versionNumber)}
                            disabled={actionLoading === `whatsapp-${ver.versionNumber}`}
                            className="px-3 py-1.5 bg-[#064e3b] hover:bg-[#065f46] text-[#34d399] border border-emerald-500/30 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            WhatsApp PDF
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          ) : activeTab === 'new-revision' ? (
            /* ============================================================ */
            /* TAB 2: CREATE NEW REVISION (QUOTATION N+1)                   */
            /* ============================================================ */
            <form onSubmit={handleCreateNewRevision} className="space-y-6">
              <div className="bg-[#121214] p-4 rounded-xl border border-[#222] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h4 className="text-base font-heading font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--color-gold)]" />
                    {isAgreementRevision ? `Final Agreement Version ${agreementVerTag} (Additional Requirements)` : `New Quotation Revision — Quotation ${nextVerNumber}`}
                  </h4>
                  <p className="text-xs text-[#888] mt-1">
                    {isAgreementRevision 
                      ? `Adding additional requirements will create and activate Final Agreement Version ${agreementVerTag}.` 
                      : 'Pre-filled with active quotation items. Submitting creates an immutable revision snapshot and updates active pointers.'}
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-[#888] tracking-wider block">Estimated Net Total</span>
                  <span className="text-xl font-bold text-[var(--color-gold)]">₹{draftFinancials.netTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Agreement Revision Toggle */}
              <div className="bg-[#121214] p-4 rounded-xl border border-[#222] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white uppercase tracking-wider block">
                    {isAgreementRevision ? '★ Save as Final Agreement Revision' : 'Save as Final Agreement'}
                  </span>
                  <p className="text-[11px] text-[#888]">
                    {isAgreementRevision 
                      ? `Will generate "Final Agreement Version ${agreementVerTag}" with additional requirements.` 
                      : 'Check to promote this snapshot directly as the active Final Agreement.'}
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isAgreementRevision}
                    onChange={(e) => setIsAgreementRevision(e.target.checked)}
                    className="w-4 h-4 rounded accent-green-500 cursor-pointer"
                  />
                  <span className={`text-xs font-bold uppercase tracking-wider ${isAgreementRevision ? 'text-green-400' : 'text-[#888]'}`}>
                    {isAgreementRevision ? `Final Agreement v${agreementVerTag}` : 'Standard Quote'}
                  </span>
                </label>
              </div>

              {/* Revision Reason / Note */}
              <div className="bg-[#121214] p-4 rounded-xl border border-[#222]">
                <label className="block text-xs font-bold text-white uppercase tracking-wider mb-2">
                  Revision Reason / Admin Note <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={isAgreementRevision ? "e.g. Added drone, 20 extra album sheets, client approved version 2.0" : "e.g. Added drone pilot, upgraded album to 40 sheets, applied festive discount"}
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  className="w-full bg-[#0a0a0a] border border-[#222] rounded-lg px-4 py-2.5 text-white text-xs outline-none focus:border-[var(--color-gold)]"
                />
              </div>

              {/* Sub-Events & Services Editor (Matching Step 2 Quote Builder UI + Customizable) */}
              <div className="bg-[#121214] p-5 rounded-xl border border-[#222] space-y-6">
                <div className="flex justify-between items-center border-b border-[#222] pb-2">
                  <h5 className="text-xs font-heading text-[var(--color-gold)] uppercase tracking-wider font-serif font-bold">
                    Events & Service Customizations
                  </h5>
                  <span className="text-[10px] text-[#777] uppercase tracking-widest font-bold">
                    Services Total: <strong className="text-[var(--color-gold)] font-mono">₹{draftFinancials.servicesSum.toLocaleString('en-IN')}/-</strong>
                  </span>
                </div>

                {/* 1. Primary Service Category */}
                <div className="space-y-3">
                  <label className="text-[10px] uppercase tracking-widest text-[#777] font-bold block">Primary Service Category</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Object.keys(SERVICE_CATEGORIES).map(cat => (
                      <div key={cat} className="relative group">
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`w-full py-2.5 text-xs font-bold uppercase tracking-widest border transition-all rounded-sm flex items-center justify-center pr-6 pl-6 ${
                            selectedCategory === cat
                              ? 'bg-[var(--color-gold)] text-black border-[var(--color-gold)] shadow-md shadow-[var(--color-gold)]/10'
                              : 'bg-[#0e0e0e] text-[#a1a1a1] border-[#222] hover:border-[#444] hover:text-white'
                          }`}
                        >
                          <span className="text-[11px] tracking-widest truncate w-full text-center">{cat}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveCategory(cat);
                          }}
                          className="absolute top-1 right-1 p-1 text-[#777] hover:text-red-500 hover:bg-red-500/10 rounded transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                          title={`Delete category ${cat}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                    {isAddingCategory ? (
                      <div className="col-span-2 sm:col-span-3 flex gap-2 items-center bg-[#0c0c0c] p-2 border border-[#222] rounded-sm">
                        <input
                          type="text"
                          placeholder="New category name (e.g. MATERNITY)"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value.toUpperCase())}
                          className="flex-1 bg-[#111] border border-[#333] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-gold)] rounded-sm uppercase"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleSaveCategory}
                          className="px-3 py-1.5 bg-[var(--color-gold)] text-black text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-white transition-colors"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingCategory(false);
                            setNewCategoryName('');
                          }}
                          className="px-3 py-1.5 border border-[#333] text-white text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-[#222] transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="col-span-2 sm:col-span-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setIsAddingCategory(true)}
                          className="px-3 py-1.5 border border-[#333] hover:border-[var(--color-gold)] text-[var(--color-gold)] hover:bg-[#111] text-[10px] uppercase tracking-widest font-extrabold rounded-sm transition-all flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Category
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Sub-Events Selection */}
                <div className="space-y-3">
                  <label className="text-[10px] uppercase tracking-widest text-[#777] font-bold block">
                    Select Sub-Events / Celebrations ({selectedCategory})
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {Array.from(new Set([
                      ...(SERVICE_CATEGORIES[selectedCategory] || []),
                      ...subEvents.map(se => se.name).filter(Boolean)
                    ])).map(evt => {
                      const isChecked = subEvents.some(se => se.name === evt);
                      const isInCategory = (SERVICE_CATEGORIES[selectedCategory] || []).includes(evt);
                      return (
                        <div key={evt} className="relative group">
                          <button
                            type="button"
                            onClick={() => handleToggleSubEventSelection(evt)}
                            className={`w-full p-2 text-left text-[10px] font-bold uppercase tracking-wider border rounded-sm transition-all flex items-center gap-2 pr-8 ${
                              isChecked
                                ? 'bg-[#1a150c] text-[var(--color-gold)] border-[var(--color-gold)]/60'
                                : 'bg-[#0a0a0a] text-[#777] border-[#222] hover:border-[#333] hover:text-white'
                            }`}
                          >
                            <span className={`w-3.5 h-3.5 border flex items-center justify-center text-[8px] font-bold rounded-sm shrink-0 ${
                              isChecked ? 'border-[var(--color-gold)] bg-[var(--color-gold)] text-black' : 'border-[#444]'
                            }`}>
                              {isChecked && '✓'}
                            </span>
                            <span className="truncate">{evt}</span>
                          </button>
                          {isInCategory && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveSubEventFromSettings(evt);
                              }}
                              className="absolute top-1/2 -translate-y-1/2 right-1.5 p-1 text-[#777] hover:text-red-500 hover:bg-red-500/10 rounded transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                              title={`Delete sub-event ${evt}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {isAddingSubEvent ? (
                      <div className="col-span-2 sm:col-span-3 md:col-span-4 flex gap-2 items-center bg-[#0c0c0c] p-2 border border-[#222] rounded-sm mt-2">
                        <input
                          type="text"
                          placeholder={`New sub-event name for ${selectedCategory}`}
                          value={newSubEventName}
                          onChange={(e) => setNewSubEventName(e.target.value.toUpperCase())}
                          className="flex-1 bg-[#111] border border-[#333] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-gold)] rounded-sm uppercase"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleSaveSubEvent}
                          className="px-3 py-1.5 bg-[var(--color-gold)] text-black text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-white transition-colors"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingSubEvent(false);
                            setNewSubEventName('');
                          }}
                          className="px-3 py-1.5 border border-[#333] text-white text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-[#222] transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="col-span-2 sm:col-span-3 md:col-span-4 flex justify-end mt-2">
                        <button
                          type="button"
                          onClick={() => setIsAddingSubEvent(true)}
                          className="px-3 py-1.5 border border-[#333] hover:border-[var(--color-gold)] text-[var(--color-gold)] hover:bg-[#111] text-[10px] uppercase tracking-widest font-extrabold rounded-sm transition-all flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Sub-Event
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Configure Services Per Selected Sub-Event */}
                {subEvents.length > 0 && (
                  <div className="space-y-4">
                    <label className="text-[10px] uppercase tracking-widest text-[#777] font-bold block border-b border-[#222] pb-1">
                      Configure Services Per Sub-Event
                    </label>
                    <div className="space-y-4">
                      {subEvents.map((se, seIdx) => {
                        const evtName = se.name;
                        const duration = subEventDurations[evtName] || 'Half Day';
                        const activeServiceMap = {};
                        (se.services || []).forEach(s => {
                          activeServiceMap[s.name] = s;
                        });
                        const allServiceNames = Array.from(new Set([
                          ...STANDARD_SERVICES,
                          ...(se.services || []).map(s => s.name)
                        ]));

                        return (
                          <div key={`${evtName}-${seIdx}`} className="p-4 border border-[#222] bg-[#0a0a0a] rounded-sm space-y-4">
                            {/* Sub-event Header with Editable Name, Duration Selector, Remove */}
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#1c1c1c] pb-3">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-gold)] shrink-0"></span>
                                <input
                                  type="text"
                                  value={evtName}
                                  onChange={(e) => updateSubEventName(seIdx, e.target.value)}
                                  className="bg-transparent border-b border-transparent hover:border-[#333] focus:border-[var(--color-gold)] text-xs font-bold text-white uppercase tracking-wider outline-none px-1 py-0.5 flex-1 min-w-0"
                                  title="Click to customize sub-event name"
                                />
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-[9px] uppercase tracking-widest text-[#555] font-bold">Duration:</span>
                                <div className="flex gap-1 bg-[#111] p-0.5 border border-[#222] rounded-sm">
                                  {['Half Day', 'Full Day'].map(dur => (
                                    <button
                                      key={dur}
                                      type="button"
                                      onClick={() => handleSubEventDurationChange(evtName, dur)}
                                      className={`px-3 py-1 text-[9px] uppercase tracking-widest font-bold transition-all rounded-sm ${
                                        duration === dur
                                          ? 'bg-[var(--color-gold)] text-black'
                                          : 'text-[#777] hover:text-white'
                                      }`}
                                    >
                                      {dur}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeSubEvent(seIdx)}
                                  className="text-red-400 hover:text-red-300 text-[10px] font-bold uppercase tracking-wider px-2 py-1 border border-red-900/40 rounded hover:bg-red-950/30 transition-colors"
                                  title="Remove this sub-event from quotation"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>

                            {/* Services Coverage Table */}
                            <div className="space-y-2">
                              <label className="text-[9px] uppercase tracking-widest text-[#555] font-bold block mb-1">
                                Select Photography & Videography Coverage
                              </label>

                              <div className="overflow-x-auto border border-[#1a1a1a]">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="bg-[#0f0f0f] border-b border-[#1c1c1c] text-[#555] text-[9px] uppercase tracking-widest font-bold">
                                      <th className="p-2 w-12 text-center">Enable</th>
                                      <th className="p-2">Service Name</th>
                                      <th className="p-2 w-20 text-center">Qty</th>
                                      <th className="p-2 w-32 text-right">Unit Price (₹)</th>
                                      <th className="p-2 w-32 text-right">Subtotal</th>
                                      <th className="p-2 w-12 text-center">Action</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {allServiceNames.map(svc => {
                                      const existing = activeServiceMap[svc];
                                      const isSelected = Boolean(existing);
                                      const qty = isSelected ? (Number(existing.quantity) || 1) : 0;
                                      const unitPrice = isSelected ? Number(existing.price || 0) : getStandardPrice(svc, duration);

                                      return (
                                        <tr key={svc} className={`border-b border-[#1c1c1c] transition-colors ${isSelected ? 'bg-[#141414]/30' : 'opacity-60'}`}>
                                          <td className="p-2 text-center">
                                            <input
                                              type="checkbox"
                                              checked={isSelected}
                                              onChange={(e) => handleToggleServiceInSubEvent(evtName, svc, e.target.checked)}
                                              className="w-3.5 h-3.5 rounded-sm bg-[#1a1a1a] border-[#333] accent-[var(--color-gold)] cursor-pointer"
                                            />
                                          </td>
                                          <td className="p-2 font-semibold text-white">{svc}</td>
                                          <td className="p-2">
                                            <input
                                              type="number"
                                              disabled={!isSelected}
                                              min="1"
                                              value={isSelected ? qty : ''}
                                              onChange={(e) => handleServiceFieldChange(evtName, svc, 'quantity', e.target.value)}
                                              className="w-full bg-[#111] border border-[#222] text-center py-1 text-xs text-white focus:outline-none focus:border-[var(--color-gold)]/60 disabled:opacity-30 rounded-sm font-mono"
                                              placeholder="0"
                                            />
                                          </td>
                                          <td className="p-2">
                                            <div className="relative">
                                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-[#555] font-mono">₹</span>
                                              <input
                                                type="number"
                                                disabled={!isSelected}
                                                min="0"
                                                value={isSelected ? unitPrice : ''}
                                                onChange={(e) => handleServiceFieldChange(evtName, svc, 'price', e.target.value)}
                                                className="w-full bg-[#111] border border-[#222] text-right py-1 pl-5 pr-2 text-xs text-white focus:outline-none focus:border-[var(--color-gold)]/60 disabled:opacity-30 rounded-sm font-mono"
                                                placeholder={getStandardPrice(svc, duration).toString()}
                                              />
                                            </div>
                                          </td>
                                          <td className="p-2 text-right font-mono font-bold text-white pr-4">
                                            {isSelected ? `₹${(qty * unitPrice).toLocaleString('en-IN')}/-` : '₹0/-'}
                                          </td>
                                          <td className="p-2 text-center">
                                            <button
                                              type="button"
                                              onClick={() => handleRemoveServiceOption(evtName, svc)}
                                              className="p-1 text-[#777] hover:text-red-500 hover:bg-red-500/10 rounded transition-colors"
                                              title={STANDARD_SERVICES.includes(svc) ? `Delete coverage service "${svc}"` : `Remove custom service "${svc}"`}
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>

                              {addingServiceForEvt === evtName ? (
                                <div className="flex gap-2 items-center bg-[#0c0c0c] p-2 border border-[#222] rounded-sm mt-2">
                                  <input
                                    type="text"
                                    placeholder="New coverage service (e.g. Cranes)"
                                    value={newStandardServiceName}
                                    onChange={(e) => setNewStandardServiceName(e.target.value)}
                                    className="flex-1 bg-[#111] border border-[#333] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-gold)] rounded-sm"
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveStandardService(evtName)}
                                    className="px-3 py-1.5 bg-[var(--color-gold)] text-black text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-white transition-colors"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAddingServiceForEvt(null);
                                      setNewStandardServiceName('');
                                    }}
                                    className="px-3 py-1.5 border border-[#333] text-white text-[10px] font-bold uppercase tracking-wider rounded-sm hover:bg-[#222] transition-colors"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex justify-end mt-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAddingServiceForEvt(evtName);
                                      setNewStandardServiceName('');
                                    }}
                                    className="px-3 py-1.5 border border-[#333] hover:border-[var(--color-gold)] text-[var(--color-gold)] hover:bg-[#111] text-[10px] uppercase tracking-widest font-extrabold rounded-sm transition-all flex items-center gap-1.5"
                                  >
                                    <Plus className="w-3 h-3" /> Add Service Option
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Photo Album Configuration */}
              <div className="bg-[#121214] p-5 rounded-xl border border-[#222] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-white uppercase tracking-wider">Photo Album Configuration</h5>
                    <p className="text-[11px] text-[#888]">Add luxury photobooks or flush mount albums to this quote</p>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={album.enabled}
                      onChange={(e) => setAlbum({ ...album, enabled: e.target.checked })}
                      className="rounded accent-[var(--color-gold)] w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Enable Album</span>
                  </label>
                </div>

                {album.enabled && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#222]">
                    <div>
                      <span className="text-[10px] font-bold text-[#888] uppercase block mb-1">Number of Albums</span>
                      <input
                        type="number"
                        min="1"
                        value={album.numberOfAlbums}
                        onChange={(e) => setAlbum({ ...album, numberOfAlbums: Number(e.target.value) })}
                        className="w-full bg-[#09090b] border border-[#222] rounded px-3 py-2 text-white text-xs outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-[#888] uppercase block mb-1">Sheets per Album</span>
                      <input
                        type="number"
                        min="1"
                        value={album.sheets}
                        onChange={(e) => setAlbum({ ...album, sheets: Number(e.target.value) })}
                        className="w-full bg-[#09090b] border border-[#222] rounded px-3 py-2 text-white text-xs outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-[#888] uppercase block mb-1">Price per Sheet (₹)</span>
                      <input
                        type="number"
                        value={album.pricePerSheet}
                        onChange={(e) => setAlbum({ ...album, pricePerSheet: Number(e.target.value) })}
                        className="w-full bg-[#09090b] border border-[#222] rounded px-3 py-2 text-white text-xs outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Add-Ons & Extras */}
              <div className="bg-[#121214] p-5 rounded-xl border border-[#222] space-y-3">
                <div className="flex justify-between items-center">
                  <h5 className="text-xs font-bold text-white uppercase tracking-wider">Add-Ons & Extras</h5>
                  <button
                    type="button"
                    onClick={addAddOn}
                    className="text-xs text-[var(--color-gold)] hover:underline font-bold"
                  >
                    + Add Custom Add-On
                  </button>
                </div>

                {addOns.map((a, aIdx) => (
                  <div key={aIdx} className="flex items-center gap-3">
                    <input
                      type="text"
                      placeholder="Add-on item (e.g. Same Day Video Highlight Reel)"
                      value={a.name}
                      onChange={(e) => updateAddOn(aIdx, 'name', e.target.value)}
                      className="flex-1 bg-[#09090b] border border-[#222] rounded px-3 py-1.5 text-white text-xs outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Price"
                      value={a.price}
                      onChange={(e) => updateAddOn(aIdx, 'price', e.target.value)}
                      className="w-28 bg-[#09090b] border border-[#222] rounded px-3 py-1.5 text-white text-xs text-right outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeAddOn(aIdx)}
                      className="text-red-500 hover:text-red-400 text-xs p-1"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              {/* Discount Section */}
              <div className="bg-[#121214] p-5 rounded-xl border border-[#222] space-y-3">
                <h5 className="text-xs font-bold text-white uppercase tracking-wider">Discount & Adjustments</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] font-bold text-[#888] uppercase block mb-1">Discount Type</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDiscountType('amount')}
                        className={`flex-1 py-2 text-xs font-bold rounded uppercase transition-colors ${
                          discountType === 'amount' ? 'bg-white text-black' : 'bg-[#222] text-[#aaa]'
                        }`}
                      >
                        Fixed Amount (₹)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountType('percentage')}
                        className={`flex-1 py-2 text-xs font-bold rounded uppercase transition-colors ${
                          discountType === 'percentage' ? 'bg-white text-black' : 'bg-[#222] text-[#aaa]'
                        }`}
                      >
                        Percentage (%)
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-[#888] uppercase block mb-1">
                      {discountType === 'percentage' ? 'Discount Percentage (%)' : 'Discount Amount (₹)'}
                    </span>
                    <input
                      type="number"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                      className="w-full bg-[#09090b] border border-[#222] rounded px-3 py-2 text-white text-xs outline-none focus:border-[var(--color-gold)]"
                    />
                  </div>
                </div>
              </div>

              {/* Summary of New Revision */}
              <div className="bg-[#09090b] p-5 rounded-xl border border-[#d4af37]/30 space-y-2">
                <div className="flex justify-between text-xs text-[#888]">
                  <span>Services Subtotal:</span>
                  <span className="text-white font-mono">₹{draftFinancials.servicesSum.toLocaleString('en-IN')}</span>
                </div>
                {draftFinancials.albumCost > 0 && (
                  <div className="flex justify-between text-xs text-[#888]">
                    <span>Album Subtotal:</span>
                    <span className="text-white font-mono">₹{draftFinancials.albumCost.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {draftFinancials.addOnsSum > 0 && (
                  <div className="flex justify-between text-xs text-[#888]">
                    <span>Add-ons Subtotal:</span>
                    <span className="text-white font-mono">₹{draftFinancials.addOnsSum.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs text-[#888]">
                  <span>Gross Total:</span>
                  <span className="text-white font-mono">₹{draftFinancials.grossTotal.toLocaleString('en-IN')}</span>
                </div>
                {draftFinancials.discount > 0 && (
                  <div className="flex justify-between text-xs text-orange-400">
                    <span>Discount applied:</span>
                    <span className="font-mono">- ₹{draftFinancials.discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-[#222]">
                  <span>New Net Total:</span>
                  <span className="text-[var(--color-gold)] font-mono text-base">₹{draftFinancials.netTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between text-xs text-[#aaa]">
                  <span>Pending Balance (after ₹{eventData?.paidAmount || 0} paid):</span>
                  <span className="text-red-400 font-mono">₹{draftFinancials.pending.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-[#222]">
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="px-5 py-2.5 bg-[#222] hover:bg-[#333] text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === 'creating-revision'}
                  className="px-6 py-2.5 bg-[var(--color-gold)] hover:bg-[#c29d2b] text-black rounded-lg text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 shadow-lg"
                >
                  {actionLoading === 'creating-revision' 
                    ? 'Creating Snapshot...' 
                    : isAgreementRevision 
                      ? `Save & Update Final Agreement Version ${agreementVerTag}` 
                      : `Save & Create Quotation ${nextVerNumber}`}
                </button>
              </div>
            </form>
          ) : (
            /* ============================================================ */
            /* TAB 3: AUDIT HISTORY                                         */
            /* ============================================================ */
            <div className="space-y-3">
              <h4 className="text-sm font-heading font-bold text-white uppercase tracking-wider mb-2">
                Quotation Change Logs & Audit History
              </h4>

              {(!eventData?.followUps || eventData.followUps.length === 0) ? (
                <div className="py-12 text-center text-[#777] bg-[#121214] rounded-xl border border-[#222]">
                  No audit trail recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {eventData.followUps.slice().reverse().map((f, fIdx) => (
                    <div key={fIdx} className="bg-[#121214] p-3.5 rounded-lg border border-[#222] flex items-start gap-3">
                      <span className="text-xs text-[var(--color-gold)] mt-0.5">📝</span>
                      <div className="flex-1 text-xs">
                        <p className="text-white font-medium">{f.note}</p>
                        <span className="text-[10px] text-[#777] mt-0.5 block">
                          {f.date ? new Date(f.date).toLocaleString('en-IN') : 'N/A'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
