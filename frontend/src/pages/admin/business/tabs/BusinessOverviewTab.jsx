import { useState, useEffect } from 'react';
import { DollarSign, AlertCircle, TrendingDown, TrendingUp, Plus, Trash2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import LoadingScreen from '../../../../components/LoadingScreen';
import ExpenseModal from './ExpenseModal';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const COLORS = ['#22c55e', '#ef4444', '#3b82f6', '#eab308']; // Green (Shoot), Red (Exp), Blue (Prop), Yellow (Event)

export default function BusinessOverviewTab({ filter }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseTypeFilter, setExpenseTypeFilter] = useState('BOTH');
  const [expStartDate, setExpStartDate] = useState('');
  const [expEndDate, setExpEndDate] = useState('');

  useEffect(() => {
    fetchOverview();
  }, [filter]);

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams(filter).toString();
      const res = await fetch(`${API_URL}/business/overview?${queryParams}`, { credentials: 'include' });
      const data = await res.json();
      if (data.success) {
        setData(data.data);
      }
    } catch (error) {
      console.error('Failed to fetch business overview:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="flex justify-center items-center py-24 text-[var(--color-gold)]">Loading data...</div>;
  if (!data) return <div className="text-[#A1A1A1]">No data available.</div>;

  const deleteExpense = async (id) => {
    if (!window.confirm('Are you sure you want to delete this expense?')) return;
    try {
      const res = await fetch(`${API_URL}/expenses/${id}`, { method: 'DELETE', credentials: 'include' });
      const data = await res.json();
      if (data.success) {
        fetchOverview();
      } else {
        alert(data.message || 'Failed to delete expense');
      }
    } catch (error) {
      console.error(error);
      alert('An error occurred');
    }
  };

  const { overview = {}, breakdown = {}, partnerShares = [], studioExpenses = [], expenses: allExpenses } = data || {};
  const events = breakdown?.events || {};
  const sourceExpenses = Array.isArray(allExpenses) ? allExpenses : studioExpenses;

  const filteredExpenses = sourceExpenses.filter((expense) => {
    const isStudio = expense.category === 'GENERAL_STUDIO';
    if (expenseTypeFilter === 'STUDIO' && !isStudio) return false;
    if (expenseTypeFilter === 'SHOOT' && isStudio) return false;

    const expDate = expense.expenseDate ? new Date(expense.expenseDate) : null;
    if (expStartDate && expDate) {
      const start = new Date(`${expStartDate}T00:00:00`);
      if (expDate < start) return false;
    }
    if (expEndDate && expDate) {
      const end = new Date(`${expEndDate}T23:59:59.999`);
      if (expDate > end) return false;
    }
    return true;
  });

  const filteredExpenseTotal = filteredExpenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);

  const formatCurrency = (amount) => {
    if (typeof amount !== 'number' || isNaN(amount)) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(Math.round(amount));
  };

  const amountReceived = Number(overview.amountReceived) || Math.max(0, (Number(overview.totalBusiness) || 0) - (Number(overview.pendingAmount ?? overview.totalPending) || 0));
  const pendingAmount = Number(overview.pendingAmount ?? overview.totalPending) || 0;
  const totalBusiness = Number(overview.totalBusiness) || (amountReceived + pendingAmount);
  const totalExpenses = Number(overview.totalExpenses) || 0;
  const grossAmount = Number(overview.grossAmount ?? (totalBusiness - totalExpenses)) || 0;
  const netProfit = Number(overview.netProfit ?? (amountReceived - totalExpenses)) || 0;

  const chartData = [
    { name: 'Total Business', shortName: 'Total', value: totalBusiness, color: '#34d399' },
    { name: 'Amount Received', shortName: 'Received', value: amountReceived, color: '#22c55e' },
    { name: 'Pending Amount', shortName: 'Pending', value: pendingAmount, color: '#eab308' },
    { name: 'Total Expenses', shortName: 'Expenses', value: totalExpenses, color: '#ef4444' },
    { name: 'Gross Amount', shortName: 'Gross', value: grossAmount, color: '#22d3ee' },
    { name: 'Net Profit', shortName: 'Net Profit', value: netProfit, color: '#3b82f6' }
  ];

  return (
    <div className="space-y-8">
      {/* 6 Summary Cards: 3 columns x 2 rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* 1) Total Business: Received + Pending */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">1. Total Business</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-800/40">Received + Pending</span>
            </div>
            <h3 className="text-3xl font-bold text-emerald-400 mt-3">{formatCurrency(totalBusiness)}</h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Events Total: {formatCurrency(totalBusiness)}</p>
        </div>

        {/* 2) Amount Received */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">2. Amount Received</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-green-950/60 text-green-400 border border-green-800/40">Cleared Collections</span>
            </div>
            <h3 className="text-3xl font-bold text-green-500 mt-3">{formatCurrency(amountReceived)}</h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Events Paid: {formatCurrency(amountReceived)}</p>
        </div>

        {/* 3) Pending Amount */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">3. Pending Amount</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40">To Collect</span>
            </div>
            <h3 className="text-3xl font-bold text-[var(--color-gold)] mt-3">{formatCurrency(pendingAmount)}</h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Events Outstanding: {formatCurrency(pendingAmount)}</p>
        </div>

        {/* 4) Total Expenses */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">4. Total Expenses</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-red-950/60 text-red-400 border border-red-800/40">Outflows</span>
            </div>
            <h3 className="text-3xl font-bold text-red-500 mt-3">{formatCurrency(totalExpenses)}</h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Production & Studio Expenses: {formatCurrency(totalExpenses)}</p>
        </div>

        {/* 5) Gross Amount: Total Business - Expenses */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">5. Gross Amount</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-800/40">Total Business − Expenses</span>
            </div>
            <h3 className="text-3xl font-bold text-cyan-400 mt-3">{formatCurrency(grossAmount)}</h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Accrual Margin: {formatCurrency(grossAmount)}</p>
        </div>

        {/* 6) Net Profit */}
        <div className="bg-[#111] border border-[#222] rounded-xl p-6 flex flex-col justify-between hover:border-[var(--color-gold)]/40 transition-colors">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-[#A1A1A1] uppercase tracking-wider font-semibold">6. Net Profit</p>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/40">Received − Expenses</span>
            </div>
            <h3 className="text-3xl font-bold text-white mt-3">
              {formatCurrency(netProfit)}
            </h3>
          </div>
          <p className="text-xs text-[#A1A1A1] mt-4 pt-3 border-t border-[#1a1a1a]">Realized Cash In Hand: {formatCurrency(netProfit)}</p>
        </div>
      </div>

      <div className="bg-[#111] border border-[#222] rounded-xl p-4 sm:p-6">
        {/* Bar Graph Financial Breakdown */}
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="lg:w-72 shrink-0">
            <h3 className="text-lg font-bold text-white uppercase tracking-wider">Financial Breakdown</h3>
            <p className="text-[#A1A1A1] text-xs mt-2 mb-6">Visual representation of earnings, margins, and expenses for the current view.</p>
            <div className="space-y-3.5">
              {chartData.map((item, index) => (
                <div key={index} className="flex justify-between items-center text-sm">
                  <div className="flex items-center gap-2 text-[#A1A1A1]">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: item.color }}></span>
                    <span>{item.name}</span>
                  </div>
                  <span className="font-bold text-white">{formatCurrency(item.value)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="h-72 sm:h-80 min-h-[280px] flex-1 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minHeight={280}>
              <BarChart data={chartData} margin={{ top: 12, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid stroke="#222" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fill: '#A1A1A1', fontSize: 11 }}
                  axisLine={{ stroke: '#333' }}
                  tickLine={false}
                  interval={0}
                />
                <YAxis
                  tick={{ fill: '#A1A1A1', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(val) => {
                    const abs = Math.abs(val);
                    const sign = val < 0 ? '-' : '';
                    if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1).replace(/\.0$/, '')}L`;
                    if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}k`;
                    return `${sign}₹${abs}`;
                  }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  formatter={(value, _name, props) => [formatCurrency(value), props?.payload?.name || 'Amount']}
                  labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || _label}
                  contentStyle={{ backgroundColor: '#111', borderColor: '#333', color: '#fff', borderRadius: '8px' }}
                  itemStyle={{ color: '#fff' }}
                  labelStyle={{ color: '#D4AF37', fontWeight: 700, marginBottom: '4px' }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {chartData.map((entry, index) => (
                    <Cell key={`bar-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Partner Profits */}
      <div className="bg-[#111] border border-[#222] rounded-xl p-6">
        <h3 className="text-lg font-bold text-white mb-6 uppercase tracking-wider text-sm">Partner Profits (Overview)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {partnerShares && partnerShares.length > 0 ? (
            partnerShares.map(partner => (
              <div key={partner._id || partner.name} className="p-4 border border-[#222] rounded-lg bg-[#111] flex justify-between items-center">
                <div>
                  <span className="font-bold text-white uppercase text-sm block">{partner.name}</span>
                  <span className="text-xs text-[#A1A1A1] mt-1 block">{partner.percentage}% Share</span>
                </div>
                <p className="text-lg font-bold text-green-500">
                  {formatCurrency(partner.share || 0)}
                </p>
              </div>
            ))
          ) : (
            <div className="col-span-3 text-xs text-[#A1A1A1] py-2">No active partner profit data.</div>
          )}
        </div>
      </div>

      {/* Expenditures Ledger (Studio & Shoot Expenses) */}
      <div className="bg-[#111] border border-[#222] rounded-xl p-4 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Expenditures</h3>
            <p className="text-[11px] text-[#A1A1A1] mt-1">
              Showing {filteredExpenses.length} expense{filteredExpenses.length === 1 ? '' : 's'} &bull; Total:{' '}
              <span className="text-red-400 font-semibold">{formatCurrency(filteredExpenseTotal)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
            {/* Expense Type Filter */}
            <div className="flex flex-wrap bg-[#0a0a0a] border border-[#262626] rounded-md p-0.5 w-full sm:w-auto">
              {[
                { key: 'BOTH', label: 'Both' },
                { key: 'STUDIO', label: 'Studio Expenditures' },
                { key: 'SHOOT', label: 'Shoot Expenses' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setExpenseTypeFilter(opt.key)}
                  className={`flex-1 sm:flex-none px-2.5 sm:px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded transition-colors whitespace-nowrap ${
                    expenseTypeFilter === opt.key
                      ? 'bg-[var(--color-gold)] text-black'
                      : 'text-[#A1A1A1] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Date Range Filter */}
            <div className="flex flex-wrap items-center gap-2 bg-[#0a0a0a] border border-[#262626] rounded-md px-2.5 py-1.5 w-full sm:w-auto">
              <input
                type="date"
                value={expStartDate}
                onChange={(e) => setExpStartDate(e.target.value)}
                aria-label="Expense start date"
                className="flex-1 sm:flex-none bg-transparent text-xs text-white focus:outline-none [color-scheme:dark]"
              />
              <span className="text-[10px] text-[#666] uppercase">to</span>
              <input
                type="date"
                value={expEndDate}
                onChange={(e) => setExpEndDate(e.target.value)}
                aria-label="Expense end date"
                className="flex-1 sm:flex-none bg-transparent text-xs text-white focus:outline-none [color-scheme:dark]"
              />
              {(expStartDate || expEndDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setExpStartDate('');
                    setExpEndDate('');
                  }}
                  className="text-[10px] uppercase tracking-wider text-[var(--color-gold)] hover:text-white pl-1"
                >
                  Clear
                </button>
              )}
            </div>

            <button 
              onClick={() => setExpenseModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2 bg-white text-black text-xs font-bold uppercase tracking-widest rounded-md hover:bg-gray-200 transition-colors"
            >
              Add Expense
            </button>
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#A1A1A1]">
            <thead className="text-xs uppercase text-[#A1A1A1] border-b border-[#222]">
              <tr>
                <th className="px-4 py-3 font-semibold tracking-wider">Date</th>
                <th className="px-4 py-3 font-semibold tracking-wider">Type</th>
                <th className="px-4 py-3 font-semibold tracking-wider">Expense Name</th>
                <th className="px-4 py-3 font-semibold tracking-wider text-right">Price</th>
                <th className="px-4 py-3 font-semibold tracking-wider text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222]">
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-4 py-8 text-center text-[#A1A1A1]">No expenses found for this filter.</td>
                </tr>
              )}
              {filteredExpenses.map(expense => {
                const isStudio = expense.category === 'GENERAL_STUDIO';
                return (
                  <tr key={expense._id} className="hover:bg-[#1a1a1a] transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">{new Date(expense.expenseDate).toLocaleDateString()}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        isStudio
                          ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}>
                        {isStudio ? 'Studio Expenditure' : 'Shoot Expense'}
                      </span>
                      {expense.shootTitle && (
                        <span className="block text-[11px] text-[#888] mt-0.5">{expense.shootTitle}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-white">
                      {expense.expenseName}
                      {expense.description && (
                        <span className="block text-[11px] text-[#777]">{expense.description}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-red-500">{formatCurrency(expense.amount)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-center">
                      <button 
                        onClick={() => deleteExpense(expense._id)}
                        className="p-2 text-red-500 hover:bg-red-500/10 rounded transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ExpenseModal 
        isOpen={expenseModalOpen} 
        onClose={() => setExpenseModalOpen(false)} 
        category="GENERAL_STUDIO" 
        referenceId={null} 
        onSave={fetchOverview} 
      />
    </div>
  );
}
