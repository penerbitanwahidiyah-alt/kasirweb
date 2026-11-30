import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { rupiah } from '../lib/format';
import Layout from '../components/Layout';

type Product = { id: string; name: string; price: number; stock: number; category_id: string | null };
type Category = { id: string; name: string };
type CartItem = { product_id: string; name: string; price: number; qty: number; stock: number };

export default function POS() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payment, setPayment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from('products').select('id, name, price, stock, category_id').order('name'),
      supabase.from('categories').select('id, name').order('name'),
    ]).then(([productResult, categoryResult]) => {
      setProducts(productResult.data || []);
      setCategories(categoryResult.data || []);
    });
  }, []);

  const addToCart = (p: Product) =>
    setCart(prev => {
      const ex = prev.find(i => i.product_id === p.id);
      if (!ex) return [...prev, { product_id: p.id, name: p.name, price: Number(p.price), qty: 1, stock: p.stock }];
      return prev.map(i => (i.product_id === p.id ? { ...i, qty: Math.min(i.qty + 1, i.stock) } : i));
    });

  const updateQty = (id: string, delta: number) =>
    setCart(prev => prev.map(i => (i.product_id === id ? { ...i, qty: Math.min(i.stock, Math.max(1, i.qty + delta)) } : i)));

  const removeItem = (id: string) => setCart(prev => prev.filter(i => i.product_id !== id));

  const filteredProducts = selectedCategory === 'all'
    ? products
    : products.filter(p => p.category_id === selectedCategory);

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const paid = parseFloat(payment) || 0;
  const change = paid - total;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    if (cart.length === 0) { setError('Keranjang kosong'); return; }
    if (paid < total) { setError('Pembayaran tidak cukup'); return; }
    setLoading(true);
    // Harga, kasir, dan organisasi ditentukan server; klien hanya mengirim produk dan jumlah.
    const { error } = await supabase.rpc('create_transaction', {
      p_items: cart.map(i => ({ product_id: i.product_id, quantity: i.qty })),
      p_payment_amount: paid,
    });
    setLoading(false);
    if (error) { setError(error.message); return; }
    navigate('/transactions');
  };

  return (
    <Layout title="Kasir" subtitle="Pilih produk untuk memulai transaksi">
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="pos-grid">
        <section>
          <h2 className="section-title">Produk</h2>
          <div className="form-group">
            <label htmlFor="pos-category-filter">Filter Kategori</label>
            <select
              id="pos-category-filter"
              className="input"
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
            >
              <option value="all">Semua Kategori</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </div>
          <div className="product-grid">
            {filteredProducts.map(p => (
              <button key={p.id} type="button" className="product-tile" disabled={p.stock <= 0} onClick={() => addToCart(p)}>
                <div className="tile-name">{p.name}</div>
                <div className="tile-price">{rupiah(p.price)}</div>
                <div className="tile-stock">{p.stock > 0 ? `Stok: ${p.stock}` : 'Habis'}</div>
              </button>
            ))}
            {filteredProducts.length === 0 && (
              <p className="text-muted text-sm">Tidak ada produk pada kategori ini.</p>
            )}
          </div>
        </section>

        <aside className="card pos-cart">
          <h2 className="section-title">Keranjang</h2>
          {cart.length === 0 ? <p className="text-muted text-sm mb-3">Belum ada item.</p> : (
            <table className="data-table mb-3">
              <thead><tr><th>Produk</th><th>Qty</th><th className="num">Subtotal</th><th></th></tr></thead>
              <tbody>
                {cart.map(i => (
                  <tr key={i.product_id}>
                    <td>{i.name}</td>
                    <td>
                      <span className="qty">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateQty(i.product_id, -1)} aria-label={`Kurangi ${i.name}`}>−</button>
                        {i.qty}
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => updateQty(i.product_id, 1)} aria-label={`Tambah ${i.name}`}>+</button>
                      </span>
                    </td>
                    <td className="num">{rupiah(i.price * i.qty)}</td>
                    <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => removeItem(i.product_id)} aria-label={`Hapus ${i.name}`}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="summary">
            <div className="summary-row"><span className="text-muted text-sm">Total</span><span className="total">{rupiah(total)}</span></div>
            {paid > 0 && (
              <div className="summary-row">
                <span className="text-muted text-sm">{change >= 0 ? 'Kembalian' : 'Kurang'}</span>
                <strong style={{ color: change >= 0 ? 'var(--success)' : 'var(--danger)' }}>{rupiah(Math.abs(change))}</strong>
              </div>
            )}
          </div>

          <form onSubmit={submit}>
            <div className="form-group">
              <label htmlFor="payment">Jumlah Pembayaran</label>
              <input id="payment" type="number" min="0" step="1" required className="input" value={payment} onChange={e => setPayment(e.target.value)} />
            </div>
            <button type="submit" disabled={loading || cart.length === 0} className="btn btn-primary btn-block">
              {loading ? 'Menyimpan…' : 'Simpan Transaksi'}
            </button>
          </form>
        </aside>
      </div>
    </Layout>
  );
}
