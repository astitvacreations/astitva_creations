import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { Save, Trash2, Plus, X, Move, Loader2, Edit2, ArrowUp, ArrowDown, ImageIcon, Upload, ExternalLink } from 'lucide-react';
import { useToastStore } from '../../store/toastStore';
import { useSettingStore } from '../../store/settingStore';
import ImageUpload from '../../components/admin/ImageUpload';

export default function Settings() {
  const { addToast } = useToastStore();
  const { settings, updateSettings, fetchSettings } = useSettingStore();
  const [formData, setFormData] = useState(settings || {});
  const [isSaving, setIsSaving] = useState(false);

  const [draggingSlide, setDraggingSlide] = useState(null); // { index, type: 'desktop' | 'mobile' }
  const dragStartRef = useRef(null);

  const parsePosition = (posStr) => {
    if (!posStr) return { x: 50, y: 50 };
    const parts = posStr.split(' ');
    let x = parseFloat(parts[0]);
    let y = parseFloat(parts[1]);
    if (isNaN(x)) x = 50;
    if (isNaN(y)) y = 50;
    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  };

  const handleDragStart = (e, index, type = 'desktop') => {
    e.preventDefault();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rect = e.currentTarget.getBoundingClientRect();
    const slide = (formData.heroSlides || [])[index];
    const posStr = type === 'mobile'
      ? (slide?.mobilePosition || '50% 50%')
      : (slide?.position || '50% 50%');
    const startPos = parsePosition(posStr);
    dragStartRef.current = {
      clientX,
      clientY,
      startX: startPos.x,
      startY: startPos.y,
      containerWidth: rect.width || 128,
      containerHeight: rect.height || 80,
      index,
      type
    };
    setDraggingSlide({ index, type });
  };

  useEffect(() => {
    if (draggingSlide === null) return;

    const handleWindowMouseMove = (e) => {
      if (!dragStartRef.current) return;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const deltaX = clientX - dragStartRef.current.clientX;
      const deltaY = clientY - dragStartRef.current.clientY;

      const percentDeltaX = (deltaX / dragStartRef.current.containerWidth) * 100;
      const percentDeltaY = (deltaY / dragStartRef.current.containerHeight) * 100;

      const newX = Math.max(0, Math.min(100, dragStartRef.current.startX - percentDeltaX));
      const newY = Math.max(0, Math.min(100, dragStartRef.current.startY - percentDeltaY));

      const positionStr = `${Math.round(newX)}% ${Math.round(newY)}%`;

      setFormData((prev) => {
        const slides = [...(prev.heroSlides || [])];
        if (slides[dragStartRef.current.index]) {
          const type = dragStartRef.current.type;
          if (type === 'mobile') {
            slides[dragStartRef.current.index] = {
              ...slides[dragStartRef.current.index],
              mobilePosition: positionStr
            };
          } else {
            slides[dragStartRef.current.index] = {
              ...slides[dragStartRef.current.index],
              position: positionStr
            };
          }
        }
        return { ...prev, heroSlides: slides };
      });
    };

    const handleWindowMouseUp = () => {
      setDraggingSlide(null);
      dragStartRef.current = null;
    };

    window.addEventListener('mousemove', handleWindowMouseMove, { passive: false });
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('touchmove', handleWindowMouseMove, { passive: false });
    window.addEventListener('touchend', handleWindowMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('touchmove', handleWindowMouseMove);
      window.removeEventListener('touchend', handleWindowMouseUp);
    };
  }, [draggingSlide]);

  const handleResetSlidePosition = (index, type = 'desktop') => {
    setFormData((prev) => {
      const slides = [...(prev.heroSlides || [])];
      if (slides[index]) {
        if (type === 'mobile') {
          slides[index] = { ...slides[index], mobilePosition: '50% 50%' };
        } else {
          slides[index] = { ...slides[index], position: '50% 50%' };
        }
      }
      return { ...prev, heroSlides: slides };
    });
    addToast(`${type === 'mobile' ? 'Mobile' : 'Desktop'} slide position reset to center`, 'success');
  };

  const [activeCat, setActiveCat] = useState('WEDDING');
  const [newCatInput, setNewCatInput] = useState('');
  const [newSubInput, setNewSubInput] = useState('');

  const [newServiceInput, setNewServiceInput] = useState('');
  const [newProgressOptionInput, setNewProgressOptionInput] = useState('');
  const [editingProgressIndex, setEditingProgressIndex] = useState(null);
  const [editProgressInput, setEditProgressInput] = useState('');
  const [replacingSwIndex, setReplacingSwIndex] = useState(null);
  const [imageAspects, setImageAspects] = useState({});

  // Selected Works image helpers (supports up to 30 images)
  const handleAddSelectedWorkImage = () => {
    setFormData(prev => {
      const sw = prev.selectedWorks || {};
      const currentImgs = sw.images || [];
      if (currentImgs.length >= 30) {
        addToast('Maximum limit of 30 images reached for Selected Works', 'warning');
        return prev;
      }
      const newImg = {
        url: '',
        caption: '',
        order: currentImgs.length + 1
      };
      return {
        ...prev,
        selectedWorks: {
          ...sw,
          images: [...currentImgs, newImg]
        }
      };
    });
  };

  const handleBulkAddSelectedWorks = (urls) => {
    if (!urls || urls.length === 0) return;
    setFormData(prev => {
      const sw = prev.selectedWorks || {};
      const currentImgs = sw.images || [];
      const availableSlots = 30 - currentImgs.length;
      if (availableSlots <= 0) {
        addToast('Maximum limit of 30 images reached for Selected Works', 'warning');
        return prev;
      }
      const toAdd = urls.slice(0, availableSlots).map((u, i) => ({
        url: typeof u === 'string' ? u : (u?.url || ''),
        caption: '',
        order: currentImgs.length + i + 1
      })).filter(x => Boolean(x.url));

      if (urls.length > availableSlots) {
        addToast(`Added ${toAdd.length} photos. Maximum of 30 photos reached.`, 'warning');
      } else {
        addToast(`Added ${toAdd.length} photo(s) to Selected Works`, 'success');
      }

      return {
        ...prev,
        selectedWorks: {
          ...sw,
          images: [...currentImgs, ...toAdd]
        }
      };
    });
  };

  const handleReplaceSelectedWorkPhoto = async (index, file) => {
    if (!file) return;
    setReplacingSwIndex(index);
    try {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const uploadData = new FormData();
      uploadData.append('image', file);
      const res = await fetch(`${apiBase}/upload`, {
        method: 'POST',
        body: uploadData
      });
      const data = await res.json();
      if (res.ok && data.url) {
        handleUpdateSelectedWorkImage(index, 'url', data.url);
        addToast('Photo replaced successfully!', 'success');
      } else {
        throw new Error(data.message || 'Upload failed');
      }
    } catch (err) {
      console.error('Failed to replace photo:', err);
      addToast(err.message || 'Failed to replace photo', 'error');
    } finally {
      setReplacingSwIndex(null);
    }
  };

  const handleRemoveSelectedWorkImage = (index) => {
    setFormData(prev => {
      const sw = prev.selectedWorks || {};
      const currentImgs = (sw.images || []).filter((_, i) => i !== index);
      const reordered = currentImgs.map((img, i) => ({ ...img, order: i + 1 }));
      return {
        ...prev,
        selectedWorks: {
          ...sw,
          images: reordered
        }
      };
    });
  };

  const handleMoveSelectedWorkImage = (index, direction) => {
    setFormData(prev => {
      const sw = prev.selectedWorks || {};
      const currentImgs = [...(sw.images || [])];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= currentImgs.length) return prev;

      const temp = currentImgs[index];
      currentImgs[index] = currentImgs[targetIndex];
      currentImgs[targetIndex] = temp;

      const reordered = currentImgs.map((img, i) => ({ ...img, order: i + 1 }));
      return {
        ...prev,
        selectedWorks: {
          ...sw,
          images: reordered
        }
      };
    });
  };

  const handleUpdateSelectedWorkImage = (index, field, value) => {
    setFormData(prev => {
      const sw = prev.selectedWorks || {};
      const currentImgs = [...(sw.images || [])];
      if (currentImgs[index]) {
        currentImgs[index] = { ...currentImgs[index], [field]: value };
      }
      return {
        ...prev,
        selectedWorks: {
          ...sw,
          images: currentImgs
        }
      };
    });
  };

  useEffect(() => { fetchSettings(); }, []);

  // Update local formData only if the database settings are loaded initially or successfully saved,
  // preventing active edits from being lost.
  useEffect(() => {
    if (settings) {
      setFormData(settings);
      // set activeCat dynamically if activeCat is not in serviceCategories keys anymore
      const cats = settings.serviceCategories || {};
      const catKeys = Object.keys(cats);
      if (catKeys.length > 0 && !catKeys.includes(activeCat)) {
        setActiveCat(catKeys[0]);
      }
    }
  }, [settings]);

  const isDirty = JSON.stringify(formData) !== JSON.stringify(settings);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateSettings(formData);
      addToast('Settings updated successfully!', 'success');
    } catch (error) {
      addToast(error.message || 'Failed to update settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };


  // ── Hero Slides helpers ──
  const heroSlides = formData.heroSlides || [];
  const [isUploadingMobile, setIsUploadingMobile] = useState({});

  const handleAddHeroSlide = (input) => {
    const items = Array.isArray(input) ? input : [input];
    const newSlides = items.map((item) => ({
      imageUrl: typeof item === 'object' ? item.url : item,
      mobileImageUrl: '',
      caption: '',
      description: '',
    }));
    setFormData((prev) => ({ ...prev, heroSlides: [...(prev.heroSlides || []), ...newSlides] }));
  };

  const removeHeroSlide = (index) => {
    setFormData((prev) => ({
      ...prev,
      heroSlides: prev.heroSlides.filter((_, i) => i !== index),
    }));
  };

  const updateSlideCaption = (index, cap) => {
    setFormData((prev) => {
      const slides = [...prev.heroSlides];
      slides[index] = { ...slides[index], caption: cap };
      return { ...prev, heroSlides: slides };
    });
  };

  const updateSlideDescription = (index, desc) => {
    setFormData((prev) => {
      const slides = [...prev.heroSlides];
      slides[index] = { ...slides[index], description: desc };
      return { ...prev, heroSlides: slides };
    });
  };

  const handleMobileImageUpload = async (index, file) => {
    if (!file) return;
    setIsUploadingMobile((prev) => ({ ...prev, [index]: true }));
    try {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const uploadData = new FormData();
      uploadData.append('image', file);

      const response = await fetch(`${apiBase}/upload`, {
        method: 'POST',
        body: uploadData,
      });
      const data = await response.json();
      if (response.ok) {
        setFormData((prev) => {
          const slides = [...prev.heroSlides];
          slides[index] = { ...slides[index], mobileImageUrl: typeof data === 'string' ? data : data?.url, mobilePosition: '50% 50%' };
          return { ...prev, heroSlides: slides };
        });
        addToast('Mobile slide image uploaded successfully', 'success');
      } else {
        throw new Error(data.message || 'Upload failed');
      }
    } catch (error) {
      console.error(error);
      addToast(error.message || 'Failed to upload mobile image', 'error');
    } finally {
      setIsUploadingMobile((prev) => ({ ...prev, [index]: false }));
    }
  };

  // ── Customizable Service & Sub-Events helpers ──
  const handleAddCategory = () => {
    if (!newCatInput.trim()) return;
    const catUpper = newCatInput.trim().toUpperCase();
    const currentCats = { ...(formData.serviceCategories || {}) };
    if (currentCats[catUpper]) {
      addToast('Category already exists!', 'error');
      return;
    }
    currentCats[catUpper] = [];
    setFormData(prev => ({ ...prev, serviceCategories: currentCats }));
    setActiveCat(catUpper);
    setNewCatInput('');
    addToast(`Added category "${catUpper}"`, 'success');
  };

  const handleRemoveCategory = (cat) => {
    if (!window.confirm(`Are you sure you want to permanently delete the category "${cat}" and all its sub-events?`)) return;
    const currentCats = { ...(formData.serviceCategories || {}) };
    delete currentCats[cat];
    setFormData(prev => ({ ...prev, serviceCategories: currentCats }));
    
    const remaining = Object.keys(currentCats);
    if (remaining.length > 0) {
      setActiveCat(remaining[0]);
    } else {
      setActiveCat('');
    }
    addToast(`Removed category "${cat}"`, 'success');
  };

  const handleAddSubEvent = () => {
    if (!activeCat) {
      addToast('Please select or add a category first!', 'error');
      return;
    }
    if (!newSubInput.trim()) return;
    const subUpper = newSubInput.trim().toUpperCase();
    const currentCats = { ...(formData.serviceCategories || {}) };
    const currentSubs = currentCats[activeCat] || [];
    if (currentSubs.includes(subUpper)) {
      addToast('Sub-event already exists under this category!', 'error');
      return;
    }
    currentCats[activeCat] = [...currentSubs, subUpper];
    setFormData(prev => ({ ...prev, serviceCategories: currentCats }));
    setNewSubInput('');
    addToast(`Added sub-event "${subUpper}" to "${activeCat}"`, 'success');
  };

  const handleRemoveSubEvent = (subToRemove) => {
    if (!activeCat) return;
    const currentCats = { ...(formData.serviceCategories || {}) };
    const currentSubs = currentCats[activeCat] || [];
    currentCats[activeCat] = currentSubs.filter(sub => sub !== subToRemove);
    setFormData(prev => ({ ...prev, serviceCategories: currentCats }));
    addToast(`Removed sub-event "${subToRemove}" from "${activeCat}"`, 'success');
  };

  const handleAddService = () => {
    if (!newServiceInput.trim()) return;
    const serviceName = newServiceInput.trim();
    const currentServices = [...(formData.standardServices || [])];
    if (currentServices.includes(serviceName)) {
      addToast('Standard service already exists!', 'error');
      return;
    }
    setFormData(prev => ({ ...prev, standardServices: [...currentServices, serviceName] }));
    setNewServiceInput('');
    addToast(`Added standard service "${serviceName}"`, 'success');
  };

  const handleRemoveService = (serviceToRemove) => {
    if (!window.confirm(`Are you sure you want to permanently remove "${serviceToRemove}" from standard services?`)) return;
    const currentServices = [...(formData.standardServices || [])];
    setFormData(prev => ({ ...prev, standardServices: currentServices.filter(s => s !== serviceToRemove) }));
    addToast(`Removed standard service "${serviceToRemove}"`, 'success');
  };

  // ── Progress Tracking Options helpers ──
  const handleAddProgressOption = () => {
    if (!newProgressOptionInput.trim()) return;
    const optUpper = newProgressOptionInput.trim().toUpperCase();
    const currentOptions = [...(formData.progressTrackingOptions || [])];
    if (currentOptions.includes(optUpper)) {
      addToast('Option already exists!', 'error');
      return;
    }
    setFormData(prev => ({ ...prev, progressTrackingOptions: [...currentOptions, optUpper] }));
    setNewProgressOptionInput('');
    addToast(`Added progress option "${optUpper}"`, 'success');
  };

  const handleRemoveProgressOption = (optToRemove) => {
    setFormData(prev => ({ 
      ...prev, 
      progressTrackingOptions: (prev.progressTrackingOptions || []).filter(o => o !== optToRemove) 
    }));
    addToast(`Removed progress option "${optToRemove}"`, 'success');
  };

  const handleSaveEditProgressOption = (index) => {
    if (!editProgressInput.trim()) return;
    const optUpper = editProgressInput.trim().toUpperCase();
    const currentOptions = [...(formData.progressTrackingOptions || [])];
    if (currentOptions.includes(optUpper) && currentOptions[index] !== optUpper) {
      addToast('Option already exists!', 'error');
      return;
    }
    currentOptions[index] = optUpper;
    setFormData(prev => ({ ...prev, progressTrackingOptions: currentOptions }));
    setEditingProgressIndex(null);
    setEditProgressInput('');
    addToast(`Updated progress option`, 'success');
  };

  const inputClass = "w-full bg-[#1a1a1a] border border-[#333] px-4 py-3 text-white focus:outline-none focus:border-[var(--color-gold)] transition-colors";
  const labelClass = "block text-xs uppercase tracking-widest text-[#A1A1A1] mb-2";

  return (
    <>
      <Helmet>
        <title>Settings | Admin Dashboard</title>
      </Helmet>

      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h2 className="font-heading text-3xl text-white mb-1">Platform Settings</h2>
          <p className="text-[#A1A1A1] text-sm">Configure core platform integrations, branding, hero slideshow, and security.</p>
        </div>

        {/* ── General Info ── */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222]"><h3 className="font-heading text-xl text-white">General Info</h3></div>
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelClass}>Studio Name</label>
                <input type="text" value={formData.studioName || ''} onChange={e => setFormData({ ...formData, studioName: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Contact Email</label>
                <input type="email" value={formData.contactEmail || ''} onChange={e => setFormData({ ...formData, contactEmail: e.target.value })} className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>WhatsApp Number (For Quotes)</label>
              <input type="text" value={formData.whatsappNumber || ''} onChange={e => setFormData({ ...formData, whatsappNumber: e.target.value })} className={inputClass} />
            </div>
            <div className="pt-6 border-t border-[#222]">
              <div className="flex items-center justify-between">
                <div>
                  <label className={labelClass}>Show "Get a Quote" Widgets</label>
                  <p className="text-[#A1A1A1] text-xs">Toggle the visibility of the "Get a Quote" button and the popup on the website.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, showQuoteWidgets: !formData.showQuoteWidgets })}
                  className={`w-12 h-6 rounded-full transition-colors relative ${formData.showQuoteWidgets !== false ? 'bg-[var(--color-gold)]' : 'bg-[#333]'}`}
                >
                  <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${formData.showQuoteWidgets !== false ? 'translate-x-7' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>

            <div className="pt-6 border-t border-[#222]">
              <label className={labelClass}>Progress Tracking Options</label>
              <p className="text-[#A1A1A1] text-xs mb-4">Manage the checkboxes available for tracking progress in Event Cards.</p>
              
              <div className="space-y-2 mb-4">
                {(formData.progressTrackingOptions || []).map((opt, idx) => (
                  <div key={idx} className="flex justify-between items-center bg-[#050505] border border-[#222] px-4 py-2 rounded-sm">
                    {editingProgressIndex === idx ? (
                      <div className="flex-1 flex gap-2 mr-4">
                        <input 
                          type="text" 
                          value={editProgressInput} 
                          onChange={(e) => setEditProgressInput(e.target.value)} 
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEditProgressOption(idx);
                            }
                          }}
                          className="flex-1 bg-[#1a1a1a] border border-[#333] px-3 py-1 text-white focus:outline-none focus:border-[var(--color-gold)] transition-colors text-sm uppercase"
                        />
                        <button onClick={() => handleSaveEditProgressOption(idx)} className="text-[#22c55e] text-xs font-bold px-2 py-1 hover:bg-[#1a1a1a] rounded transition-colors">SAVE</button>
                        <button onClick={() => setEditingProgressIndex(null)} className="text-[#A1A1A1] text-xs font-bold px-2 py-1 hover:bg-[#1a1a1a] rounded transition-colors">CANCEL</button>
                      </div>
                    ) : (
                      <>
                        <span className="text-sm font-semibold tracking-wider text-white">{opt}</span>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => {
                              setEditingProgressIndex(idx);
                              setEditProgressInput(opt);
                            }}
                            className="text-blue-500 hover:text-blue-400 p-1 transition-colors"
                            title="Edit Option"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleRemoveProgressOption(opt)}
                            className="text-red-500 hover:text-red-400 p-1 transition-colors"
                            title="Remove Option"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
                {(!formData.progressTrackingOptions || formData.progressTrackingOptions.length === 0) && (
                  <p className="text-[#A1A1A1] text-xs italic">No tracking options defined.</p>
                )}
              </div>
              
              <div className="flex gap-2">
                <input 
                  type="text"
                  value={newProgressOptionInput}
                  onChange={(e) => setNewProgressOptionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddProgressOption();
                    }
                  }}
                  placeholder="NEW OPTION (E.G. ALBUM DELIVERED)"
                  className="flex-1 bg-[#1a1a1a] border border-[#333] px-4 py-2 text-white focus:outline-none focus:border-[var(--color-gold)] transition-colors text-sm uppercase"
                />
                <button 
                  onClick={handleAddProgressOption}
                  className="px-6 py-2 bg-[var(--color-gold)] text-black font-bold uppercase tracking-widest hover:bg-white transition-colors"
                >
                  Add
                </button>
              </div>
            </div>
            <div className="pt-6 border-t border-[#222]">
              <label className={labelClass}>Owner / Founder Image (About Us Page)</label>
              <p className="text-[#A1A1A1] text-xs mb-4">This image will be displayed in the 'About Founder' section on the Home page and the 'Our Story' section on the About Us page.</p>
              {formData.ownerImage && (
                <div className="relative w-40 aspect-[4/5] mb-4 group">
                  <img src={formData.ownerImage} alt="Owner" className="w-full h-full object-cover rounded-sm border border-[#333]" />
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, ownerImage: '' })}
                    className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
              <ImageUpload
                label={formData.ownerImage ? "Change Image" : "Upload Image"}
                multiple={false}
                onUpload={(data) => setFormData(prev => ({ ...prev, ownerImage: typeof data === 'string' ? data : data?.url }))}
              />
            </div>
            <div className="pt-6 border-t border-[#222]">
              <label className={labelClass}>Call To Action (CTA) Section Image (Home Page)</label>
              <p className="text-[#A1A1A1] text-xs mb-4">This image will be displayed with a parallax effect in the "Ready to start a new project?" section before the footer on the Home page.</p>
              {formData.ctaImage && (
                <div className="relative w-40 aspect-video mb-4 group">
                  <img src={formData.ctaImage} alt="CTA Background" className="w-full h-full object-cover rounded-sm border border-[#333]" />
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, ctaImage: '' })}
                    className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-sm opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
              <ImageUpload
                label={formData.ctaImage ? "Change Image" : "Upload Image"}
                multiple={false}
                onUpload={(data) => setFormData(prev => ({ ...prev, ctaImage: typeof data === 'string' ? data : data?.url }))}
              />
            </div>
          </div>
        </motion.div>

        {/* ── Hero Slideshow ── */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222]">
            <h3 className="font-heading text-xl text-white mb-1">Home Page Hero Slideshow</h3>
            <p className="text-[#A1A1A1] text-xs uppercase tracking-widest">
              Images auto-advance every 5 seconds · Add a description for each slide
            </p>
          </div>
          <div className="p-6 space-y-6">
            {/* Overall Main Centered Caption & Description */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-[#222]">
              <div>
                <label className={labelClass}>Initial Intro Main Caption</label>
                <input 
                  type="text" 
                  value={formData.heroMainCaption || ''} 
                  onChange={e => setFormData({ ...formData, heroMainCaption: e.target.value })} 
                  placeholder="e.g. Capturing Timeless Elegance" 
                  className={inputClass} 
                />
                <p className="text-[#555] text-[10px] uppercase tracking-widest mt-1">Displayed centered on site load</p>
              </div>
              <div>
                <label className={labelClass}>Initial Intro Main Description</label>
                <textarea 
                  value={formData.heroMainDescription || ''} 
                  onChange={e => setFormData({ ...formData, heroMainDescription: e.target.value })} 
                  placeholder="e.g. Your Story, Told Cinematically." 
                  rows={1} 
                  className={`${inputClass} resize-none`} 
                />
                <p className="text-[#555] text-[10px] uppercase tracking-widest mt-1">Supports line breaks</p>
              </div>
            </div>

            <ImageUpload label="Add Hero Slide Images" onUpload={handleAddHeroSlide} />

            {heroSlides.length > 0 ? (
              <div className="space-y-3 mt-4">
                {heroSlides.map((slide, i) => (
                  <div key={i} className="flex gap-4 items-center bg-[#0a0a0a] border border-[#1a1a1a] p-3 rounded-sm">
                    {/* Side-by-Side Slide Preview Containers */}
                    <div className="flex gap-2 flex-shrink-0">
                      {/* Draggable Desktop Slide Image Container */}
                      <div className="flex flex-col items-center gap-1">
                        <div 
                          className="relative w-36 h-20 bg-[#111] border border-[#222] overflow-hidden group cursor-grab active:cursor-grabbing select-none rounded-sm"
                          onMouseDown={(e) => handleDragStart(e, i)}
                          onTouchStart={(e) => handleDragStart(e, i)}
                          title="Drag desktop image to position crop alignment"
                        >
                          <img
                            src={slide.imageUrl}
                            alt={`Desktop Slide ${i + 1}`}
                            style={{
                              objectPosition: slide.position || '50% 50%',
                              pointerEvents: 'none'
                            }}
                            className="w-full h-full object-cover select-none"
                            draggable="false"
                          />
                          {/* Hover Overlay */}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center pointer-events-none select-none">
                            <Move className="w-5 h-5 text-[var(--color-gold)] mb-1 animate-pulse" />
                            <span className="text-[8px] text-white uppercase tracking-widest font-bold">Drag to Align</span>
                          </div>
                        </div>
                        <span className="text-[8px] text-[#555] uppercase tracking-wider font-bold">Desktop</span>
                      </div>

                      {/* Responsive Mobile Image Container */}
                      <div className="flex flex-col items-center gap-1">
                        <input 
                          type="file" 
                          accept="image/*"
                          className="hidden"
                          id={`mobile-upload-${i}`}
                          onChange={(e) => handleMobileImageUpload(i, e.target.files[0])}
                        />

                        {slide.mobileImageUrl ? (
                          <div className="flex flex-col items-center gap-1">
                            <div 
                              className="relative w-14 h-20 bg-[#111] border border-[#222] overflow-hidden group cursor-grab active:cursor-grabbing select-none rounded-sm"
                              onMouseDown={(e) => handleDragStart(e, i, 'mobile')}
                              onTouchStart={(e) => handleDragStart(e, i, 'mobile')}
                              title="Drag mobile image to position crop alignment"
                            >
                              <img
                                src={slide.mobileImageUrl}
                                alt={`Mobile Slide ${i + 1}`}
                                style={{
                                  objectPosition: slide.mobilePosition || '50% 50%',
                                  pointerEvents: 'none'
                                }}
                                className="w-full h-full object-cover select-none"
                                draggable="false"
                              />
                              {/* Hover Drag Overlay */}
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center pointer-events-none select-none">
                                <Move className="w-3.5 h-3.5 text-[var(--color-gold)] mb-0.5 animate-pulse" />
                                <span className="text-[6px] text-white uppercase tracking-widest font-bold text-center">Drag</span>
                              </div>
                            </div>
                            
                            {/* Action Buttons below the thumbnail */}
                            <div className="flex gap-1.5 items-center select-none" onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => document.getElementById(`mobile-upload-${i}`)?.click()}
                                className="text-[8px] text-[var(--color-gold)] hover:text-white uppercase tracking-widest font-bold transition-colors"
                              >
                                Edit
                              </button>
                              <span className="text-[8px] text-[#333]">|</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData((prev) => {
                                    const slides = [...prev.heroSlides];
                                    slides[i] = { ...slides[i], mobileImageUrl: '', mobilePosition: '50% 50%' };
                                    return { ...prev, heroSlides: slides };
                                  });
                                  addToast('Mobile slide image removed', 'success');
                                }}
                                className="text-[8px] text-red-500 hover:text-white uppercase tracking-widest font-bold transition-colors"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div 
                            onClick={() => !isUploadingMobile[i] && document.getElementById(`mobile-upload-${i}`)?.click()}
                            className="relative w-14 h-20 bg-[#070707] border border-dashed border-[#333] hover:border-[var(--color-gold)]/60 transition-colors flex flex-col items-center justify-center cursor-pointer select-none rounded-sm"
                            title="Upload vertical mobile version of this image"
                          >
                            {isUploadingMobile[i] ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[var(--color-gold)]" />
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5 text-[#555] hover:text-white" />
                                <span className="text-[7px] text-[#555] uppercase tracking-widest font-bold mt-1">+ Mob</span>
                              </>
                            )}
                          </div>
                        )}
                        <span className="text-[8px] text-[#555] uppercase tracking-wider font-bold">Mobile</span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <input
                        type="text"
                        value={slide.caption || ''}
                        onChange={(e) => updateSlideCaption(i, e.target.value)}
                        placeholder="Slide caption (gold category prefix)"
                        className="w-full bg-transparent border-b border-[#333] py-1 text-xs text-[var(--color-gold)] placeholder-[var(--color-gold)]/40 focus:outline-none focus:border-[var(--color-gold)] transition-colors uppercase tracking-wider font-semibold"
                      />
                      <input
                        type="text"
                        value={slide.description || ''}
                        onChange={(e) => updateSlideDescription(i, e.target.value)}
                        placeholder="Slide description (main heading text)"
                        className="w-full bg-transparent border-b border-[#333] py-1 text-sm text-white focus:outline-none focus:border-[var(--color-gold)] transition-colors"
                      />
                      
                      <div className="flex justify-between items-center text-[9px] uppercase tracking-widest text-[#555] font-bold gap-4 flex-wrap">
                        <div className="flex flex-col gap-0.5">
                          <span>Desk: {slide.position || '50% 50%'}</span>
                          {slide.mobileImageUrl && <span>Mob: {slide.mobilePosition || '50% 50%'}</span>}
                        </div>
                        <div className="flex gap-2">
                          <button 
                            type="button"
                            onClick={() => handleResetSlidePosition(i, 'desktop')}
                            className="text-[var(--color-gold)] hover:text-white transition-colors"
                          >
                            Reset Desk
                          </button>
                          {slide.mobileImageUrl && (
                            <button 
                              type="button"
                              onClick={() => handleResetSlidePosition(i, 'mobile')}
                              className="text-[var(--color-gold)] hover:text-white transition-colors border-l border-[#333] pl-2"
                            >
                              Reset Mob
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => removeHeroSlide(i)}
                      className="flex-shrink-0 text-[#555] hover:text-red-500 transition-colors p-1"
                      title="Remove slide"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <p className="text-[#555] text-xs">{heroSlides.length} slide{heroSlides.length !== 1 ? 's' : ''} · Remember to Save Settings after editing.</p>
              </div>
            ) : (
              <p className="text-[#555] text-xs mt-2">
                No slides uploaded yet — fallback stock images will be shown on the home page until you add slides.
              </p>
            )}
          </div>
        </motion.div>

        {/* ── Integrations & SEO ── */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222]"><h3 className="font-heading text-xl text-white">Integrations & SEO</h3></div>
          <div className="p-6 space-y-6">
            <div>
              <label className={labelClass}>Meta Pixel ID</label>
              <input type="text" value={formData.metaPixelId || ''} onChange={e => setFormData({ ...formData, metaPixelId: e.target.value })} placeholder="e.g. 123456789012345" className={inputClass} />
              <p className="text-[#777] text-xs mt-2">Required for tracking ad conversions and Facebook/Instagram traffic.</p>
            </div>
            <div>
              <label className={labelClass}>Google Analytics (G-XXXXX)</label>
              <input type="text" value={formData.googleAnalyticsId || ''} onChange={e => setFormData({ ...formData, googleAnalyticsId: e.target.value })} placeholder="e.g. G-ABC123XYZ" className={inputClass} />
            </div>
          </div>
        </motion.div>

        {/* ── Home Page "Why Astitva" Feature Section (Below Services) ── */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222]">
            <h3 className="font-heading text-xl text-white mb-1">Home Feature Section ("Why Astitva")</h3>
            <p className="text-[#A1A1A1] text-xs uppercase tracking-widest">
              Editorial montage displayed directly below "Our Services" on the homepage.
            </p>
          </div>
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelClass}>Tagline (Gold Subheading)</label>
                <input
                  type="text"
                  value={formData.featureSection?.tagline ?? 'WHY ASTITVA CREATIONS?'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    featureSection: { ...(prev.featureSection || {}), tagline: e.target.value }
                  }))}
                  placeholder="e.g. WHY ASTITVA CREATIONS?"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Section Title (Serif Heading)</label>
                <input
                  type="text"
                  value={formData.featureSection?.title ?? 'Candid Wedding Photographers in South India'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    featureSection: { ...(prev.featureSection || {}), title: e.target.value }
                  }))}
                  placeholder="e.g. Candid Wedding Photographers in South India"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Description / Story Paragraphs</label>
              <textarea
                value={formData.featureSection?.description ?? ''}
                onChange={e => setFormData(prev => ({
                  ...prev,
                  featureSection: { ...(prev.featureSection || {}), description: e.target.value }
                }))}
                rows={5}
                placeholder="Share your artistic philosophy, storytelling approach, and passion for candid weddings..."
                className={`${inputClass} resize-y`}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelClass}>CTA Button Text</label>
                <input
                  type="text"
                  value={formData.featureSection?.buttonText ?? 'LEARN MORE'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    featureSection: { ...(prev.featureSection || {}), buttonText: e.target.value }
                  }))}
                  placeholder="e.g. LEARN MORE"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>CTA Button Link</label>
                <input
                  type="text"
                  value={formData.featureSection?.buttonLink ?? '/about'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    featureSection: { ...(prev.featureSection || {}), buttonLink: e.target.value }
                  }))}
                  placeholder="e.g. /about or /contact"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Collage Photos Management */}
            <div className="pt-6 border-t border-[#222] space-y-6">
              <h4 className="text-white font-semibold text-sm uppercase tracking-wider">Collage Photos (Left Montage)</h4>
              
              {/* Tall Vertical Image */}
              <div>
                <label className={labelClass}>1. Tall Portrait Image (Main Vertical Photo)</label>
                <div className="flex gap-4 items-center">
                  <div className="w-24 h-36 bg-[#050505] border border-[#222] rounded-sm overflow-hidden flex-shrink-0">
                    {formData.featureSection?.tallImage ? (
                      <img src={formData.featureSection.tallImage} alt="Tall feature" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[#555] uppercase text-center p-2">No Image</div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={formData.featureSection?.tallImage ?? ''}
                      onChange={e => setFormData(prev => ({
                        ...prev,
                        featureSection: { ...(prev.featureSection || {}), tallImage: e.target.value }
                      }))}
                      placeholder="Image URL or upload below"
                      className={inputClass}
                    />
                    <ImageUpload
                      label="Upload Portrait Photo"
                      multiple={false}
                      onUpload={(data) => {
                        const url = typeof data === 'string' ? data : data?.url;
                        if (url) {
                          setFormData(prev => ({
                            ...prev,
                            featureSection: { ...(prev.featureSection || {}), tallImage: url }
                          }));
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* 3 Stacked Horizontal Photos */}
              <div className="space-y-4">
                <label className={labelClass}>2. Stacked Photos (3 Landscape Images on Right of Montage)</label>
                {[0, 1, 2].map((idx) => {
                  const currentImgs = formData.featureSection?.stackedImages || [];
                  const imgUrl = currentImgs[idx] || '';
                  return (
                    <div key={idx} className="flex gap-4 items-center bg-[#0a0a0a] p-3 border border-[#1a1a1a] rounded-sm">
                      <div className="w-24 h-16 bg-[#111] border border-[#222] rounded-sm overflow-hidden flex-shrink-0">
                        {imgUrl ? (
                          <img src={imgUrl} alt={`Stacked photo ${idx + 1}`} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[9px] text-[#555] uppercase">Photo {idx + 1}</div>
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="flex gap-2 items-center">
                          <span className="text-[10px] text-[var(--color-gold)] font-bold uppercase w-16">Photo #{idx + 1}</span>
                          <input
                            type="text"
                            value={imgUrl}
                            onChange={(e) => {
                              const newImgs = [...(formData.featureSection?.stackedImages || ['', '', ''])];
                              newImgs[idx] = e.target.value;
                              setFormData(prev => ({
                                ...prev,
                                featureSection: { ...(prev.featureSection || {}), stackedImages: newImgs }
                              }));
                            }}
                            placeholder={`Stacked Image ${idx + 1} URL`}
                            className={inputClass}
                          />
                        </div>
                        <ImageUpload
                          label={`Upload Stacked Photo ${idx + 1}`}
                          multiple={false}
                          onUpload={(data) => {
                            const url = typeof data === 'string' ? data : data?.url;
                            if (url) {
                              const newImgs = [...(formData.featureSection?.stackedImages || ['', '', ''])];
                              newImgs[idx] = url;
                              setFormData(prev => ({
                                ...prev,
                                featureSection: { ...(prev.featureSection || {}), stackedImages: newImgs }
                              }));
                            }
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>

        {/* ── Home "Selected Works" Gallery Showcase ── */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222] flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h3 className="font-heading text-xl text-white mb-1">Home "Selected Works" Showcase Gallery</h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--color-gold)]/10 text-[var(--color-gold)] border border-[var(--color-gold)]/30">
                  {(formData.selectedWorks?.images || []).length} / 30 Photos
                </span>
              </div>
              <p className="text-[#A1A1A1] text-xs uppercase tracking-widest">
                Displayed on the homepage between "Why Astitva Creations" and "What We Do". Supports up to 30 horizontal and vertical photos.
              </p>
            </div>
            <button
              type="button"
              disabled={(formData.selectedWorks?.images || []).length >= 30}
              onClick={handleAddSelectedWorkImage}
              className="px-4 py-2 bg-[var(--color-gold)] hover:bg-[#c49f33] disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold text-xs uppercase tracking-wider rounded-sm flex items-center gap-2 transition-colors shadow-md"
            >
              <Plus className="w-4 h-4" /> Add Photo URL
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Tagline, Title, Description */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className={labelClass}>Section Tagline (Gold Uppercase)</label>
                <input
                  type="text"
                  value={formData.selectedWorks?.tagline ?? 'CURATED PORTFOLIO'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    selectedWorks: { ...(prev.selectedWorks || {}), tagline: e.target.value }
                  }))}
                  placeholder="e.g. CURATED PORTFOLIO"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Section Title (Serif Heading)</label>
                <input
                  type="text"
                  value={formData.selectedWorks?.title ?? 'Selected Works'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    selectedWorks: { ...(prev.selectedWorks || {}), title: e.target.value }
                  }))}
                  placeholder="e.g. Selected Works"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>CTA Button Text</label>
                <input
                  type="text"
                  value={formData.selectedWorks?.buttonText ?? 'VIEW PORTFOLIO'}
                  onChange={e => setFormData(prev => ({
                    ...prev,
                    selectedWorks: { ...(prev.selectedWorks || {}), buttonText: e.target.value }
                  }))}
                  placeholder="e.g. VIEW PORTFOLIO"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Section Description Subtitle</label>
              <input
                type="text"
                value={formData.selectedWorks?.description ?? 'A glimpse into our timeless love stories and celebratory frames.'}
                onChange={e => setFormData(prev => ({
                  ...prev,
                  selectedWorks: { ...(prev.selectedWorks || {}), description: e.target.value }
                }))}
                placeholder="A brief subtitle introducing the selected works collection..."
                className={inputClass}
              />
            </div>

            {/* Quick Bulk Upload Dropzone */}
            {(formData.selectedWorks?.images || []).length < 30 && (
              <div className="p-4 bg-[#0a0a0e] border border-[#222] rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-gold)] flex items-center gap-2">
                    <Upload className="w-4 h-4" /> Bulk Upload Photos (Up to {30 - (formData.selectedWorks?.images || []).length} more)
                  </label>
                  <span className="text-[10px] text-[#777]">Supports JPG, PNG, WEBP — automatically optimized</span>
                </div>
                <ImageUpload
                  label="Drag and drop or click to add photos to Selected Works"
                  multiple={true}
                  onUpload={(uploaded) => {
                    const list = Array.isArray(uploaded) ? uploaded : [uploaded];
                    const urls = list.map(item => (typeof item === 'string' ? item : item?.url)).filter(Boolean);
                    handleBulkAddSelectedWorks(urls);
                  }}
                />
              </div>
            )}

            {/* Photos List with Reordering */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <label className={labelClass}>
                  Gallery Photos & Display Order ({(formData.selectedWorks?.images || []).length} / 30 photos)
                </label>
                <span className="text-[11px] text-[#888]">
                  Horizontal & vertical photos will arrange dynamically on the home page.
                </span>
              </div>

              {(formData.selectedWorks?.images || []).length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[#333] rounded-sm text-[#777] text-xs">
                  No images in Selected Works yet. Use the upload box above or click "+ Add Photo URL" to add images.
                </div>
              ) : (
                <div className="space-y-4">
                  {(formData.selectedWorks?.images || []).map((img, idx) => (
                    <div
                      key={idx}
                      className="bg-[#0c0c10] border border-[#222] hover:border-[#383842] p-4 rounded-xl flex flex-col md:flex-row items-center gap-4 transition-all shadow-sm"
                    >
                      {/* Order Badge & Reorder Arrows */}
                      <div className="flex md:flex-col items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveSelectedWorkImage(idx, 'up')}
                          className="p-1.5 text-[#888] hover:text-white hover:bg-[#222] rounded disabled:opacity-20 transition-colors cursor-pointer"
                          title="Move Up in display order"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <span className="w-8 h-8 rounded-full bg-[var(--color-gold)]/15 text-[var(--color-gold)] font-mono text-xs font-bold flex items-center justify-center border border-[var(--color-gold)]/40 shadow-inner">
                          {idx + 1}
                        </span>
                        <button
                          type="button"
                          disabled={idx === (formData.selectedWorks?.images || []).length - 1}
                          onClick={() => handleMoveSelectedWorkImage(idx, 'down')}
                          className="p-1.5 text-[#888] hover:text-white hover:bg-[#222] rounded disabled:opacity-20 transition-colors cursor-pointer"
                          title="Move Down in display order"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Photo Thumbnail: Vertical for vertical images, Horizontal for horizontal images */}
                      <div className="shrink-0 flex flex-col items-center gap-1">
                        <div
                          className={`rounded-lg overflow-hidden bg-[#16161b] border border-[#2c2c34] relative flex items-center justify-center shadow-md transition-all duration-300 ${
                            imageAspects[img.url] === 'vertical'
                              ? 'w-24 h-36 md:w-28 md:h-40' // Vertical (Portrait)
                              : 'w-36 h-24 md:w-44 md:h-28' // Horizontal (Landscape)
                          }`}
                        >
                          {img.url ? (
                            <>
                              <img
                                src={img.url}
                                alt={`Work ${idx + 1}`}
                                onLoad={(e) => {
                                  const isV = e.target.naturalHeight > e.target.naturalWidth;
                                  setImageAspects(prev => ({
                                    ...prev,
                                    [img.url]: isV ? 'vertical' : 'horizontal'
                                  }));
                                }}
                                className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                              />
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase tracking-wider bg-black/85 text-[var(--color-gold)] backdrop-blur-sm border border-white/10 shadow">
                                {imageAspects[img.url] === 'vertical' ? 'Vertical' : 'Horizontal'}
                              </span>
                            </>
                          ) : (
                            <div className="text-center p-2 text-[#555]">
                              <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-40" />
                              <span className="text-[9px] uppercase tracking-wider block font-semibold">No Image</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Direct Image URL & Details (Spacious, full width with min-w-0 to prevent squishing) */}
                      <div className="flex-1 min-w-0 w-full space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-white">
                              Photo #{idx + 1}
                            </span>
                            {imageAspects[img.url] && (
                              <span className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border ${
                                imageAspects[img.url] === 'vertical'
                                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/30'
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              }`}>
                                {imageAspects[img.url] === 'vertical' ? 'Portrait (Vertical)' : 'Landscape (Horizontal)'}
                              </span>
                            )}
                          </div>
                          {img.url && (
                            <a
                              href={img.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-[var(--color-gold)] hover:underline flex items-center gap-1 font-semibold transition-colors"
                            >
                              View Full <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div>
                          <label className="text-[10px] text-[#888] uppercase tracking-wider block mb-1">
                            Cloudinary / Direct Image URL
                          </label>
                          <input
                            type="text"
                            value={img.url || ''}
                            onChange={(e) => handleUpdateSelectedWorkImage(idx, 'url', e.target.value)}
                            placeholder="https://res.cloudinary.com/..."
                            className="w-full bg-[#0a0a0d] border border-[#282830] focus:border-[var(--color-gold)] rounded-lg px-3 py-2 text-white text-xs font-mono outline-none transition-colors"
                          />
                        </div>
                      </div>

                      {/* Compact Replace & Delete Actions */}
                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        <label
                          className="px-3 py-2 bg-[#1b1b22] hover:bg-[#262632] text-white border border-[#333] hover:border-[var(--color-gold)]/50 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-sm"
                          title="Upload a new photo to replace this image"
                        >
                          <Upload className="w-3.5 h-3.5 text-[var(--color-gold)]" />
                          <span>{replacingSwIndex === idx ? 'Uploading...' : 'Replace'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={replacingSwIndex !== null}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleReplaceSelectedWorkPhoto(idx, file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveSelectedWorkImage(idx)}
                          className="p-2 text-rose-400 hover:text-white hover:bg-rose-900/40 rounded-lg border border-rose-900/30 transition-colors cursor-pointer"
                          title="Delete photo from Selected Works"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="bg-[#111] border border-[#222]">
          <div className="p-6 border-b border-[#222]">
            <h3 className="font-heading text-xl text-white mb-1">Customizable Service Categories & Sub-Events</h3>
            <p className="text-[#A1A1A1] text-xs uppercase tracking-widest">
              Manage the event types, sub-celebrations, and standard services offered in quotes
            </p>
          </div>
          <div className="p-6 space-y-8">
            
            {/* Row 1: Categories & Sub-events */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-[#1c1c1c] pb-8">
              
              {/* Primary Categories Left Column */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <label className="text-xs uppercase tracking-widest text-[#A1A1A1] font-bold">1. Primary Categories</label>
                </div>
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {Object.keys(formData.serviceCategories || {}).map((cat) => (
                    <div 
                      key={cat} 
                      onClick={() => setActiveCat(cat)}
                      className={`flex justify-between items-center p-3 border cursor-pointer transition-all rounded-sm ${
                        activeCat === cat 
                          ? 'bg-[#1a150c] border-[var(--color-gold)] text-[var(--color-gold)] font-bold' 
                          : 'bg-[#0a0a0a] border-[#222] text-[#A1A1A1] hover:border-[#444] hover:text-white'
                      }`}
                    >
                      <span className="text-xs uppercase tracking-widest">{cat}</span>
                      <button 
                        type="button; e.stopPropagation()"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveCategory(cat);
                        }}
                        className="text-[#555] hover:text-red-500 transition-colors p-1"
                        title={`Delete Category ${cat}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {Object.keys(formData.serviceCategories || {}).length === 0 && (
                    <div className="text-xs text-[#555] italic">No service categories defined.</div>
                  )}
                </div>

                {/* Add Category Form */}
                <div className="flex gap-2 pt-2">
                  <input 
                    type="text" 
                    placeholder="e.g. MATERNITY"
                    value={newCatInput}
                    onChange={(e) => setNewCatInput(e.target.value)}
                    className="flex-1 bg-[#1a1a1a] border border-[#333] px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--color-gold)] uppercase"
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCategory())}
                  />
                  <button 
                    type="button"
                    onClick={handleAddCategory}
                    className="px-4 py-2 bg-[var(--color-gold)] hover:bg-white text-black font-bold text-xs uppercase tracking-widest transition-colors flex items-center gap-1 rounded-sm"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>

              {/* Sub-events Right Column */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <label className="text-xs uppercase tracking-widest text-[#A1A1A1] font-bold">
                    2. Sub-Events under {activeCat ? `"${activeCat}"` : 'None'}
                  </label>
                </div>
                <div className="bg-[#0a0a0a] border border-[#222] p-4 min-h-[220px] rounded-sm space-y-4">
                  {activeCat ? (
                    <>
                      <div className="flex flex-wrap gap-2 max-h-[160px] overflow-y-auto pr-1">
                        {(formData.serviceCategories?.[activeCat] || []).map((sub) => (
                          <div 
                            key={sub}
                            className="bg-[#111] border border-[#333] text-white px-2.5 py-1.5 rounded-sm text-[10px] uppercase tracking-wider font-bold flex items-center gap-2"
                          >
                            <span>{sub}</span>
                            <button 
                              type="button"
                              onClick={() => handleRemoveSubEvent(sub)}
                              className="text-[#555] hover:text-red-500 transition-colors"
                              title={`Remove ${sub}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        {(formData.serviceCategories?.[activeCat] || []).length === 0 && (
                          <div className="text-xs text-[#555] italic p-4 w-full text-center">
                            No sub-events in this category yet. Add one below!
                          </div>
                        )}
                      </div>

                      {/* Add Sub-Event Form */}
                      <div className="flex gap-2 border-t border-[#1c1c1c] pt-3">
                        <input 
                          type="text" 
                          placeholder="e.g. PRE BABY SHOOT"
                          value={newSubInput}
                          onChange={(e) => setNewSubInput(e.target.value)}
                          className="flex-1 bg-[#1a1a1a] border border-[#333] px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--color-gold)] uppercase"
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSubEvent())}
                        />
                        <button 
                          type="button"
                          onClick={handleAddSubEvent}
                          className="px-4 py-2 bg-[var(--color-gold)] hover:bg-white text-black font-bold text-xs uppercase tracking-widest transition-colors flex items-center gap-1 rounded-sm"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#555] italic p-8 text-center">
                      Select or add a primary category from the left column to configure its sub-events.
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Row 2: Standard Services */}
            <div className="space-y-4">
              <label className="text-xs uppercase tracking-widest text-[#A1A1A1] font-bold">3. Standard Services Offered in Quotes</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {(formData.standardServices || []).map((service) => (
                  <div 
                    key={service}
                    className="flex justify-between items-center p-3 bg-[#0a0a0a] border border-[#222] rounded-sm"
                  >
                    <span className="text-xs text-white">{service}</span>
                    <button 
                      type="button"
                      onClick={() => handleRemoveService(service)}
                      className="text-[#555] hover:text-red-500 transition-colors p-1"
                      title={`Remove Standard Service ${service}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Standard Service Form */}
              <div className="flex gap-2 max-w-md pt-2">
                <input 
                  type="text" 
                  placeholder="e.g. Cinematic Highlights"
                  value={newServiceInput}
                  onChange={(e) => setNewServiceInput(e.target.value)}
                  className="flex-1 bg-[#1a1a1a] border border-[#333] px-3 py-2 text-xs text-white focus:outline-none focus:border-[var(--color-gold)]"
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddService())}
                />
                <button 
                  type="button"
                  onClick={handleAddService}
                  className="px-4 py-2 bg-[var(--color-gold)] hover:bg-white text-black font-bold text-xs uppercase tracking-widest transition-colors flex items-center gap-1 rounded-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Service
                </button>
              </div>
            </div>

          </div>
        </motion.div>

        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-8 py-4 bg-[var(--color-gold)] text-black uppercase tracking-widest font-bold text-sm hover:bg-white transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Floating Save Prompt */}
      <AnimatePresence>
        {isDirty && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-6 right-6 z-50 bg-[#111] border border-[var(--color-gold)] p-4 shadow-2xl flex items-center gap-4 max-w-sm rounded"
          >
            <div className="flex-1">
              <h4 className="text-white font-bold text-xs uppercase tracking-wider">Unsaved Changes</h4>
              <p className="text-[#A1A1A1] text-[10px] uppercase tracking-widest mt-1">Remember to save your settings to apply them live.</p>
            </div>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-2 bg-[var(--color-gold)] text-black uppercase tracking-widest font-bold text-[10px] hover:bg-white transition-colors flex items-center gap-1 disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" /> Save
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
