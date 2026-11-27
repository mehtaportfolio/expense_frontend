import React, { useMemo, useState } from 'react';
import { Expense } from '../types/database';
import { CircularProgress } from '../components/CircularProgress';
import { BarChart } from '../components/BarChart';
import { TransactionModal } from '../components/TransactionModal';
import { CalendarIcon } from 'lucide-react';
interface DashboardProps {
  expenses: Expense[];
  mode: 'view' | 'edit';
  onExpenseUpdate?: () => void;
  onOpenKids?: () => void;
}
export function Dashboard({
  expenses,
  mode,
  onExpenseUpdate,
  onOpenKids
}: DashboardProps) {
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    expenseType: string;
    transactions: Expense[];
  }>({
    isOpen: false,
    expenseType: '',
    transactions: []
  });
  const currentMonthData = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth() + 1; // 1-12
    const currentYear = now.getFullYear();

    const monthExpenses = expenses.filter(exp => {
      const dateStr = exp.date.split('T')[0];
      const dateParts = dateStr.split('-');
      const expYear = parseInt(dateParts[0]);
      const expMonth = parseInt(dateParts[1]);
      return expYear === currentYear && expMonth === currentMonth;
    });
    const income = monthExpenses.filter(e => e.expense_type === 'income').reduce((sum, e) => sum + e.amount, 0);
    const expense = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    const total = income + expense;
    const balance = income - expense;
    return {
      income,
      expense,
      total,
      balance,
      count: monthExpenses.length,
      expenses: monthExpenses
    };
  }, [expenses]);

  const expenseTypeChartData = useMemo(() => {
    const typeTotals: Record<string, number> = {};

    currentMonthData.expenses.forEach(exp => {
      const normalizedType = exp.expense_type.toLowerCase();
      if (normalizedType === 'income') return;
      typeTotals[normalizedType] = (typeTotals[normalizedType] || 0) + exp.amount;
    });



    return Object.entries(typeTotals)
      .map(([type, amount]) => ({
        label: type.charAt(0).toUpperCase() + type.slice(1),
        value: amount
      }))
      .sort((a, b) => b.value - a.value); // Sort by amount descending
  }, [currentMonthData.expenses]);

  const dailyChartData = useMemo(() => {
    const dailyTotals: Record<number, number> = {};
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    for (let i = 1; i <= daysInMonth; i++) {
      dailyTotals[i] = 0;
    }

    currentMonthData.expenses.forEach(exp => {
      if (exp.expense_type.toLowerCase() === 'income') return;
      const dateStr = exp.date.split('T')[0];
      const day = parseInt(dateStr.split('-')[2]);
      if (dailyTotals[day] !== undefined) {
        dailyTotals[day] += exp.amount;
      }
    });

    return Object.entries(dailyTotals).map(([day, amount]) => ({
      label: day,
      value: amount
    }))
    .filter(item => item.value > 0)
    .sort((a, b) => parseInt(a.label) - parseInt(b.label));
  }, [currentMonthData.expenses]);

  const handleBarClick = (expenseTypeLabel: string) => {
    // Convert display label back to database format (lowercase)
    const expenseType = expenseTypeLabel.toLowerCase();

    const transactions = currentMonthData.expenses.filter(
      exp => exp.expense_type.toLowerCase() === expenseType
    );

    setModalState({
      isOpen: true,
      expenseType: expenseTypeLabel,
      transactions
    });
  };

  const handleDailyBarClick = (dayLabel: string) => {
    const day = parseInt(dayLabel);
    const transactions = currentMonthData.expenses.filter(exp => {
      if (exp.expense_type.toLowerCase() === 'income') return false;
      const dateStr = exp.date.split('T')[0];
      const expDay = parseInt(dateStr.split('-')[2]);
      return expDay === day;
    });

    setModalState({
      isOpen: true,
      expenseType: `Day ${day}`,
      transactions
    });
  };

  const handleModalClose = () => {
    setModalState(prev => ({ ...prev, isOpen: false }));
  };

  const handleTransactionUpdate = () => {
    onExpenseUpdate?.();
  };
  const monthName = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });

  return <div className="space-y-6">
      <div className="text-center">
        <div className="relative flex items-center justify-center gap-2 mb-2 min-h-8">
          <CalendarIcon className="w-5 h-5 text-secondary" />
          <h2 className="text-xl font-semibold text-primary">{monthName}</h2>
          <button
            type="button"
            onClick={onOpenKids}
            aria-label="Open kids total"
            title="Open kids total"
            className="absolute right-0 flex h-8 w-8 items-center justify-center rounded-full border border-primary bg-secondary text-sm font-bold text-primary hover:bg-tertiary focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            K
          </button>
        </div>
        <p className="text-sm text-tertiary">
          {currentMonthData.count} transactions this month
        </p>
      </div>

      <div className="flex justify-center py-8">
        <CircularProgress value={currentMonthData.total} max={currentMonthData.total > 0 ? currentMonthData.total * 1.2 : 100000} size={240} strokeWidth={16} label="Current Month Expenses" sublabel={`${currentMonthData.count} transactions`} />
      </div>

      {expenseTypeChartData.length > 0 && (
        <div className="mt-8">
          <BarChart
            data={expenseTypeChartData}
            title="Current Month Expenses by Type"
            height={180}
            showValues={true}
            onBarClick={handleBarClick}
          />
        </div>
      )}

      {dailyChartData.length > 0 && (
        <div className="mt-8">
          <BarChart
            data={dailyChartData}
            title="Daily Total Expenses"
            height={180}
            showValues={true}
            onBarClick={handleDailyBarClick}
          />
        </div>
      )}

      <TransactionModal
        isOpen={modalState.isOpen}
        onClose={handleModalClose}
        expenseType={modalState.expenseType}
        transactions={modalState.transactions}
        mode={mode}
        onTransactionUpdate={handleTransactionUpdate}
      />
    </div>;
}
