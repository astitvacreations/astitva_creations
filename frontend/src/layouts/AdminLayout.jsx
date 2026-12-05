import { useEffect, useState, Suspense } from 'react';
import { Outlet, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LayoutDashboard, Image as ImageIcon, BookOpen, Settings, LogOut, FileText, Star, IndianRupee, Terminal, MessageSquare, Globe, Users, UserCheck, Shield, PieChart, Camera, Menu, X } from 'lucide-react';
import useAuthStore from '../store/authStore';
import LoadingScreen from '../components/LoadingScreen';
import AdminErrorBoundary from '../components/AdminErrorBoundary';

export default function AdminLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  
  const { admin, isAuthenticated, isLoading, checkAuth, logout } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, []); // Always verify session on mount

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  if (isLoading && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center text-[var(--color-gold)]">
        <div className="w-8 h-8 border-2 border-[var(--color-gold)] border-t-transparent rounded-full animate-spin mb-3"></div>
        <span className="text-xs uppercase tracking-widest text-[#A1A1A1]">Verifying Session...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  const baseMenu = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/admin/dashboard' },
    { name: 'Business', icon: PieChart, path: '/admin/business' },
    { name: 'Events', icon: BookOpen, path: '/admin/events' },
    { name: 'Quotes', icon: FileText, path: '/admin/quotes' },
    { name: 'Team', icon: Users, path: '/admin/team' },
    { name: 'Client Gallery', icon: Camera, path: '/admin/client-gallery' },

    { name: 'Projects', icon: ImageIcon, path: '/admin/projects' },
    { name: 'Services', icon: BookOpen, path: '/admin/services' },
    { name: 'Landing Pages', icon: Globe, path: '/admin/landing-pages' },
    { name: 'Pricing Engine', icon: IndianRupee, path: '/admin/pricing' },
    { name: 'Leads', icon: UserCheck, path: '/admin/leads' },
    { name: 'Testimonials', icon: MessageSquare, path: '/admin/testimonials' },
    { name: 'Feedback', icon: Star, path: '/admin/feedback' },
    { name: 'Settings', icon: Settings, path: '/admin/settings' },
  ];

  let menu = [];

  if (admin?.email === 'ssaiprasanth333@gmail.com') {
    menu = [...baseMenu];
    menu.push({ name: 'Permissions', icon: Shield, path: '/admin/permissions' });
    menu.push({ name: 'Dev Options', icon: Terminal, path: '/admin/developer' });
  } else {
    // Filter base menu based on permissions
    const adminPerms = admin?.permissions || [];
    menu = baseMenu.filter(item => adminPerms.includes(item.path));
    
    // Add Permissions menu if they have access
    if (adminPerms.includes('/admin/permissions')) {
      menu.push({ name: 'Permissions', icon: Shield, path: '/admin/permissions' });
    }
  }

  // Route protection
  const isAllowed = admin?.email === 'ssaiprasanth333@gmail.com' || 
    (admin?.permissions && admin.permissions.includes(location.pathname));
  
  if (location.pathname !== '/admin' && location.pathname !== '/admin/' && !isAllowed) {
     // If they land on a page they don't have access to, redirect to their first allowed page, or login
     if (menu.length > 0) {
       return <Navigate to={menu[0].path} replace />;
     } else {
       return <Navigate to="/admin/login" replace />;
     }
  }

  return (
    <div className="flex h-[100dvh] min-h-screen overflow-hidden bg-[#050505] text-white font-body">
      {/* Desktop Sidebar */}
      <aside className="w-60 xl:w-64 bg-[#111] border-r border-[#222] hidden lg:flex flex-col h-[100dvh] shrink-0 sticky top-0">
        <div className="h-16 sm:h-20 flex items-center justify-center border-b border-[#222] shrink-0">
          <span className="font-heading text-xl tracking-widest text-[var(--color-gold)] uppercase">Astitva Admin</span>
        </div>
        
        <nav className="flex-1 py-6 px-4 space-y-1.5 overflow-y-auto">
          {menu.map((item) => (
            <Link 
              key={item.name} 
              to={item.path}
              className={`flex items-center gap-3.5 px-5 py-3.5 rounded-lg transition-all duration-300 ${location.pathname.includes(item.path) ? 'bg-[var(--color-gold)]/10 text-[var(--color-gold)]' : 'text-[#A1A1A1] hover:bg-[#222] hover:text-white'}`}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              <span className="text-sm uppercase tracking-wider font-semibold truncate">{item.name}</span>
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-[#222] shrink-0">
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3.5 px-5 py-3.5 w-full rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span className="text-sm uppercase tracking-wider font-semibold">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-[100dvh] overflow-hidden relative">
        <header className="h-16 sm:h-20 border-b border-[#222] bg-[#111] flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 sticky top-0 z-30 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle admin navigation"
              className="lg:hidden p-2 rounded-lg border border-[#2a2a2a] bg-[#181818] text-[var(--color-gold)] hover:bg-[#222] transition-colors shrink-0"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <h2 className="font-heading text-lg sm:text-2xl text-white truncate">Dashboard Overview</h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button 
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[var(--color-gold)] text-black flex items-center justify-center font-bold text-xs sm:text-sm uppercase cursor-pointer lg:cursor-default"
            >
              {admin?.email?.substring(0, 2) || 'AD'}
            </button>
            <div className="hidden sm:block text-sm">
              <p className="font-bold leading-tight">{admin?.email === 'ssaiprasanth333@gmail.com' ? 'Super Admin' : 'Admin'}</p>
              <p className="text-[#A1A1A1] text-xs truncate max-w-[180px]">{admin?.email}</p>
            </div>
          </div>
        </header>
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden border-b border-[#222] bg-[#111] overflow-y-auto max-h-[calc(100dvh-4rem)] z-40 shadow-2xl"
            >
              <nav className="flex flex-col py-2 px-4 space-y-1">
                {menu.map((item) => (
                  <Link 
                    key={item.name} 
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-4 px-4 py-3 rounded-lg transition-all duration-300 ${location.pathname.includes(item.path) ? 'bg-[var(--color-gold)]/10 text-[var(--color-gold)]' : 'text-[#A1A1A1] hover:bg-[#222] hover:text-white'}`}
                  >
                    <item.icon className="w-5 h-5 shrink-0" />
                    <span className="text-sm uppercase tracking-wider font-semibold">{item.name}</span>
                  </Link>
                ))}
                <div className="pt-2 mt-2 pb-2 border-t border-[#222]">
                  <button 
                    onClick={handleLogout}
                    className="flex items-center gap-4 px-4 py-3 w-full rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    <LogOut className="w-5 h-5 shrink-0" />
                    <span className="text-sm uppercase tracking-wider font-semibold">Logout</span>
                  </button>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 p-3 sm:p-5 lg:p-8 overflow-y-auto overflow-x-hidden">
          <AdminErrorBoundary key={location.pathname}>
            <Suspense fallback={
              <div className="flex flex-col items-center justify-center min-h-[400px] text-[var(--color-gold)]">
                <div className="w-8 h-8 border-2 border-[var(--color-gold)] border-t-transparent rounded-full animate-spin mb-3"></div>
                <span className="text-xs uppercase tracking-widest text-[#A1A1A1]">Loading section...</span>
              </div>
            }>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="min-h-full"
              >
                <Outlet />
              </motion.div>
            </Suspense>
          </AdminErrorBoundary>
        </div>
      </main>
    </div>
  );
}
