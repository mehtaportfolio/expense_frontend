import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircleIcon, PencilIcon, PlusIcon, TrashIcon } from 'lucide-react';
import { Button } from '../components/Button';
import { CircularProgress } from '../components/CircularProgress';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { getApiUrl } from '../lib/api';

interface KidsSummary {
  amount: number;
  count: number;
}

interface KidsTransaction {
  id: number;
  date: string;
  person_name: string;
  amount: number;
}

interface KidsProps {
  mode: 'view' | 'edit';
}

const getTodayDate = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
};

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2
}).format(amount);

const formatDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});

export function Kids({ mode }: KidsProps) {
  const [summary, setSummary] = useState<KidsSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [personNames, setPersonNames] = useState<string[]>([]);
  const [personNamesError, setPersonNamesError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [personQuery, setPersonQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<KidsTransaction[]>([]);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<KidsTransaction | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<KidsTransaction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [personName, setPersonName] = useState('');
  const [date, setDate] = useState(getTodayDate);
  const [amount, setAmount] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(true);
  const hasFilters = Boolean(fromDate || toDate || selectedPerson);

  const fetchSummary = useCallback(async () => {
    try {
      setSummaryLoading(true);
      setSummaryError(null);
      const params = new URLSearchParams();
      if (fromDate) params.set('from_date', fromDate);
      if (toDate) params.set('to_date', toDate);
      if (selectedPerson) params.set('person_name', selectedPerson);
      const query = params.toString();
      const response = await fetch(getApiUrl(`/api/kids/summary${query ? `?${query}` : ''}`));
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch kids transactions');
      }

      setSummary(data);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Failed to fetch kids transactions');
    } finally {
      setSummaryLoading(false);
    }
  }, [fromDate, selectedPerson, toDate]);

  const fetchPersonNames = useCallback(async () => {
    try {
      setPersonNamesError(null);
      const response = await fetch(getApiUrl('/api/kids/person-names'));
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch person names');
      }

      setPersonNames(data);
    } catch (err) {
      setPersonNamesError(err instanceof Error ? err.message : 'Failed to fetch person names');
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchPersonNames();
  }, [fetchPersonNames]);

  useEffect(() => {
    if (!fromDate && !toDate && !selectedPerson) {
      setTransactions([]);
      setTransactionsError(null);
      setTransactionsLoading(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (fromDate) params.set('from_date', fromDate);
    if (toDate) params.set('to_date', toDate);
    if (selectedPerson) params.set('person_name', selectedPerson);

    const fetchTransactions = async () => {
      setTransactionsLoading(true);
      setTransactionsError(null);

      try {
        const response = await fetch(getApiUrl(`/api/kids/transactions?${params.toString()}`), {
          signal: controller.signal
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch kids entries');
        }

        setTransactions(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setTransactionsError(err instanceof Error ? err.message : 'Failed to fetch kids entries');
        }
      } finally {
        if (!controller.signal.aborted) {
          setTransactionsLoading(false);
        }
      }
    };

    fetchTransactions();
    return () => controller.abort();
  }, [fromDate, selectedPerson, toDate, refreshKey]);

  const filteredPersonNames = useMemo(() => {
    const query = personQuery.trim().toLocaleLowerCase();
    if (!query) return personNames;
    return personNames.filter(name => name.toLocaleLowerCase().includes(query));
  }, [personNames, personQuery]);

  const resetEntryForm = () => {
    setPersonName('');
    setDate(getTodayDate());
    setAmount('');
    setFormError(null);
  };

  const openAddModal = () => {
    setEditingTransaction(null);
    resetEntryForm();
    setIsAddModalOpen(true);
  };

  const openEditModal = (transaction: KidsTransaction) => {
    setEditingTransaction(transaction);
    setPersonName(transaction.person_name);
    setDate(transaction.date);
    setAmount(String(transaction.amount));
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleSaveTransaction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amount);
    if (!personName.trim()) {
      setFormError('Person name is required');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Amount must be greater than zero');
      return;
    }

    setIsSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const password = sessionStorage.getItem('auth_password');
      if (editingTransaction && password) headers['X-Auth-Password'] = password;

      const response = await fetch(getApiUrl(
        editingTransaction
          ? `/api/kids/transactions/${editingTransaction.id}`
          : '/api/kids/transactions'
      ), {
        method: editingTransaction ? 'PUT' : 'POST',
        headers,
        body: JSON.stringify({
          person_name: personName.trim(),
          date,
          amount: parsedAmount
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to save kids entry');
      }

      setIsAddModalOpen(false);
      setEditingTransaction(null);
      resetEntryForm();
      setRefreshKey(key => key + 1);
      await Promise.all([fetchSummary(), fetchPersonNames()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save kids entry');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTransaction = async () => {
    if (!transactionToDelete) return;

    setIsDeleting(true);
    setDeleteError(null);
    try {
      const password = sessionStorage.getItem('auth_password');
      const response = await fetch(getApiUrl(`/api/kids/transactions/${transactionToDelete.id}`), {
        method: 'DELETE',
        headers: password ? { 'X-Auth-Password': password } : {}
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete kids entry');
      }

      setTransactionToDelete(null);
      setRefreshKey(key => key + 1);
      await fetchSummary();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete kids entry');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="relative flex items-center justify-center mb-2 min-h-8">
          <h2 className="text-xl font-semibold text-primary">Kids</h2>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openAddModal}
            aria-label="Add kids entry"
            title="Add kids entry"
            className="absolute right-0 h-10 w-10 !p-0 flex items-center justify-center rounded-full !bg-orange-500 hover:!bg-orange-600 focus:!ring-orange-500"
          >
            <PlusIcon className="w-9 h-9" strokeWidth={3} />
          </Button>
        </div>
        <p className="text-center text-sm text-tertiary">
          {hasFilters ? 'Filtered total' : 'All-time total'}
        </p>
      </div>

      {summaryError ? (
        <div role="alert" className="flex items-center justify-center gap-2 text-red-500">
          <AlertCircleIcon className="w-5 h-5" />
          <p>{summaryError}</p>
        </div>
      ) : summaryLoading ? (
        <div className="flex justify-center py-8">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" role="status" aria-label="Loading kids transactions" />
        </div>
      ) : summary ? (
        <div className="flex justify-center py-8">
          <CircularProgress
            value={summary.amount}
            max={summary.amount > 0 ? summary.amount * 1.2 : 100000}
            size={240}
            strokeWidth={16}
            label={hasFilters ? 'Filtered Total' : "Kids' Total"}
            sublabel={`${summary.count} transactions`}
            maximumFractionDigits={2}
            progressColor="orange"
          />
        </div>
      ) : null}

      <section className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="From date"
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={event => setFromDate(event.target.value)}
            className="min-w-0 px-2"
          />
          <Input
            label="To date"
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={event => setToDate(event.target.value)}
            className="min-w-0 px-2"
          />
        </div>
        <div>
          <Input
            label="Filter by person"
            value={personQuery}
            list="kids-person-name-suggestions"
            autoComplete="off"
            onChange={event => {
              const value = event.target.value;
              setPersonQuery(value);
              const selected = personNames.find(name => name.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
              setSelectedPerson(selected || null);
            }}
          />
          <datalist id="kids-person-name-suggestions">
            {filteredPersonNames.map(name => <option key={name} value={name} />)}
          </datalist>
          {personNamesError && <p role="alert" className="mt-1 text-sm text-red-500">{personNamesError}</p>}
          {personQuery.trim() && !selectedPerson && (
            <p className="mt-1 text-xs text-tertiary">Select a suggested name to filter entries.</p>
          )}
        </div>

        {hasFilters && (
          <div className="space-y-3">
            {transactionsError ? (
              <p role="alert" className="text-sm text-red-500">{transactionsError}</p>
            ) : transactionsLoading ? (
              <p className="text-sm text-tertiary">Loading kids entries...</p>
            ) : transactions.length === 0 ? (
              <p className="rounded-lg border border-primary bg-card p-4 text-center text-sm text-tertiary">
                No kids entries match these filters.
              </p>
            ) : (
              <>
                <p className="text-sm text-secondary">{transactions.length} matching entries</p>
                <div className="bg-card rounded-lg border border-primary divide-y divide-primary">
                  {transactions.map(transaction => (
                    <div key={transaction.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-primary">{transaction.person_name}</p>
                        <p className="text-sm text-tertiary">{formatDate(transaction.date)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className="whitespace-nowrap font-medium text-primary">{formatCurrency(transaction.amount)}</p>
                        {mode === 'edit' && (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(transaction)}
                              className="rounded p-2 text-tertiary transition-colors hover:bg-blue-500/10 hover:text-blue-500"
                              aria-label={`Edit ${transaction.person_name} entry`}
                            >
                              <PencilIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setTransactionToDelete(transaction);
                              }}
                              className="rounded p-2 text-tertiary transition-colors hover:bg-red-500/10 hover:text-red-500"
                              aria-label={`Delete ${transaction.person_name} entry`}
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {mode === 'view' && (
                  <p className="text-xs text-tertiary">Switch to Edit Mode to edit or delete entries.</p>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={editingTransaction ? 'Edit Kids Entry' : 'Add Kids Entry'}
      >
        <form onSubmit={handleSaveTransaction} className="space-y-4">
          <Input
            label="Person name"
            value={personName}
            onChange={event => setPersonName(event.target.value)}
            required
            autoFocus
          />
          <Input
            label="Date"
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            required
          />
          <Input
            label="Amount"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={event => setAmount(event.target.value)}
            required
          />
          {formError && <p role="alert" className="text-sm text-red-500">{formError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingTransaction ? 'Save Changes' : 'Add Entry'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(transactionToDelete)}
        onClose={() => setTransactionToDelete(null)}
        title="Delete Kids Entry"
      >
        <div className="space-y-4">
          <p className="text-secondary">
            Delete the entry for <strong className="text-primary">{transactionToDelete?.person_name}</strong>?
          </p>
          {deleteError && <p role="alert" className="text-sm text-red-500">{deleteError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTransactionToDelete(null)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={handleDeleteTransaction} disabled={isDeleting}>
              {isDeleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
