import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import axios from 'axios';
import { Printer, LayoutDashboard, LogOut, Activity, FileUp, Trash2, Edit3, X, Save, Info, ClipboardList, Plus, Users, Search, Bell, User, Database, Barcode, Box } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import './styles.css';

const API = `http://${window.location.hostname}:7950/api`;

const MetricCard = memo(({ title, value, icon }) => (
  <div className="metric-card">
    <div className="metric-icon" style={{ background: '#1a1a1a' }}>{icon}</div>
    <div className="metric-value">{value}</div>
    <div className="metric-title">{title}</div>
  </div>
));

const StockCard = memo(({ title, data }) => (
  <div className="stock-card">
    <div className="stock-label">{title}</div>
    <div className="stock-value">{data.current}</div>
    <div className="stock-info">Mín: {data.min}</div>
    <div className="stock-bar">
      <div className="stock-bar-fill" style={{ width: `${Math.min(data.percent, 100)}%` }}></div>
    </div>
  </div>
));

function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [printers, setPrinters] = useState([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [form, setForm] = useState({ model: '', ip: '', serial: '', obs: '' });
  const [stockData, setStockData] = useState({ labels: {current:0, min:130, percent:0}, ribbons: {current:0, min:20, percent:0}, logs: [] });
  const [editingLog, setEditingLog] = useState(null);
  const [editingPrinter, setEditingPrinter] = useState(null);
  const [viewingEvents, setViewingEvents] = useState(null);
  const [printerEvents, setPrinterEvents] = useState([]);
  const [eventForm, setEventForm] = useState({ date: '', description: '' });
  const [editingEvent, setEditingEvent] = useState(null);
  const [users, setUsers] = useState([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({ username: '', password: '' });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [collectors, setCollectors] = useState([]);
  const [collectorStats, setCollectorStats] = useState({ total: 0, Ativo: 0, Backup: 0, Inativo: 0, Manutenção: 0 });
  const [editingCollector, setEditingCollector] = useState(null);
  const [showCollectorModal, setShowCollectorModal] = useState(false);
  const [collectorForm, setCollectorForm] = useState({ name: '', alcis_login: '', serial: '', mac: '', status: 'Ativo', purchase_date: '', location: '', modelo: '', lote_categoria: '', event: '' });
  const [viewingCollectorEvents, setViewingCollectorEvents] = useState(null);
  const [collectorEvents, setCollectorEvents] = useState([]);
  const [collectorEventForm, setCollectorEventForm] = useState('');
  const [editingCollectorEvent, setEditingCollectorEvent] = useState(null);
  const [collectorSearch, setCollectorSearch] = useState('');
  const [collectorStatusFilter, setCollectorStatusFilter] = useState('all');

  const loadCollectors = useCallback(() => axios.get(`${API}/collectors`).then(res => setCollectors(res.data)).catch(() => setCollectors([])), []);
  const loadCollectorStats = useCallback(() => axios.get(`${API}/collectors/stats/count`).then(res => setCollectorStats(res.data)).catch(() => {}), []);
  const loadPrinters = useCallback(() => axios.get(`${API}/printers`).then(res => setPrinters(res.data)).catch(() => setPrinters([])), []);
  const loadStock = useCallback(() => axios.get(`${API}/stock`).then(res => setStockData(res.data)).catch(() => {}), []);
  const loadUsers = useCallback(() => axios.get(`${API}/users`).then(res => setUsers(res.data)).catch(() => {}), []);

  useEffect(() => {
    if (token) {
      loadPrinters();
      loadStock();
      loadUsers();
      loadCollectors();
      loadCollectorStats();
      const interval = setInterval(loadPrinters, 10000);
      return () => clearInterval(interval);
    }
  }, [token, loadPrinters, loadStock, loadUsers, loadCollectors, loadCollectorStats]);

  const handleDateMask = (value) => value.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{4})(\d+?)$/, '$1');

  const loadEvents = async (printerId) => {
    const res = await axios.get(`${API}/printers/${printerId}/events`);
    setPrinterEvents(res.data);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    try {
      if (editingEvent) {
        await axios.put(`${API}/events/${editingEvent.id}`, editingEvent);
        setEditingEvent(null);
      } else {
        await axios.post(`${API}/printers/${viewingEvents.id}/events`, eventForm);
        setEventForm({ date: '', description: '' });
      }
      loadEvents(viewingEvents.id);
    } catch { alert("Erro ao salvar"); }
  };

  const handleDeleteEvent = async (id) => {
    if (window.confirm("Excluir?")) {
      await axios.delete(`${API}/events/${id}`);
      loadEvents(viewingEvents.id);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      await axios.post(`${API}/stock/import`, formData);
      loadStock();
      alert("Sucesso!");
    } catch { alert("Erro!"); }
    finally { e.target.value = null; }
  };

  const handleDeleteLog = async (id) => {
    if (window.confirm("Excluir?")) {
      await axios.delete(`${API}/stock/logs/${id}`);
      loadStock();
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    await axios.put(`${API}/stock/logs/${editingLog.id}`, editingLog);
    setEditingLog(null);
    loadStock();
  };

  const handleSavePrinterEdit = async (e) => {
    e.preventDefault();
    await axios.put(`${API}/printers/${editingPrinter.id}`, editingPrinter);
    setEditingPrinter(null);
    loadPrinters();
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!userForm.username || !userForm.password) return alert("Preencha os campos");
    try {
      if (editingUser) {
        await axios.put(`${API}/users/${editingUser.id}`, { password: userForm.password });
        alert("Senha atualizada!");
      } else {
        await axios.post(`${API}/users/register`, userForm);
        alert("Usuário criado!");
      }
      setShowUserModal(false);
      setEditingUser(null);
      setUserForm({ username: '', password: '' });
      loadUsers();
    } catch (err) { alert(err.response?.data?.error || "Erro"); }
  };

  const handleDeleteUser = async (id) => {
    if (window.confirm("Excluir usuário?")) {
      await axios.delete(`${API}/users/${id}`);
      loadUsers();
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API}/login`, { username, password });
      localStorage.setItem('token', res.data.token);
      setToken(res.data.token);
    } catch { alert("Login inválido!"); }
  };

  const handleSaveCollector = async (e) => {
    e.preventDefault();
    try {
      if (editingCollector) {
        await axios.put(`${API}/collectors/${editingCollector.id}`, collectorForm);
      } else {
        await axios.post(`${API}/collectors`, collectorForm);
      }
      setCollectorForm({ name: '', alcis_login: '', serial: '', mac: '', status: 'Ativo', purchase_date: '', location: '', modelo: '', lote_categoria: '', event: '' });
      setEditingCollector(null);
      setShowCollectorModal(false);
      loadCollectors();
      loadCollectorStats();
    } catch { alert("Erro ao salvar"); }
  };

  const handleDeleteCollector = async (id) => {
    if (window.confirm("Excluir coletor?")) {
      await axios.delete(`${API}/collectors/${id}`);
      loadCollectors();
      loadCollectorStats();
    }
  };

  const loadCollectorEvents = async (collectorId) => {
    const res = await axios.get(`${API}/collectors/${collectorId}/events`);
    setCollectorEvents(res.data);
  };

  const handleSaveCollectorEvent = async (e) => {
    e.preventDefault();
    try {
      if (editingCollectorEvent) {
        await axios.put(`${API}/events/${editingCollectorEvent.id}`, { description: collectorEventForm });
        setEditingCollectorEvent(null);
      } else {
        await axios.post(`${API}/collectors/${viewingCollectorEvents.id}/events`, { description: collectorEventForm });
      }
      setCollectorEventForm('');
      loadCollectorEvents(viewingCollectorEvents.id);
    } catch { alert("Erro ao salvar"); }
  };

  const handleDeleteCollectorEvent = async (id) => {
    if (window.confirm("Excluir evento?")) {
      await axios.delete(`${API}/events/${id}`);
      loadCollectorEvents(viewingCollectorEvents.id);
    }
  };

  const filteredPrinters = useMemo(() => {
    return printers.filter(p => {
      const matchesSearch = !searchTerm || p.model?.toLowerCase().includes(searchTerm.toLowerCase()) || p.ip?.toLowerCase().includes(searchTerm.toLowerCase()) || p.serial?.toLowerCase().includes(searchTerm.toLowerCase());
      if (statusFilter === 'all') return matchesSearch;
      if (statusFilter === 'online') return matchesSearch && p.online_status === 'Online' && p.ip;
      if (statusFilter === 'offline') return matchesSearch && p.online_status === 'Offline' && p.ip;
      if (statusFilter === 'backup') return matchesSearch && !p.ip;
      return matchesSearch;
    });
  }, [printers, searchTerm, statusFilter]);

  const filteredCollectors = useMemo(() => {
    return collectors.filter(c => {
      const matchesSearch = !collectorSearch || c.name?.toLowerCase().includes(collectorSearch.toLowerCase()) || c.serial?.toLowerCase().includes(collectorSearch.toLowerCase());
      if (collectorStatusFilter === 'all') return matchesSearch;
      return matchesSearch && c.status === collectorStatusFilter;
    });
  }, [collectors, collectorSearch, collectorStatusFilter]);

  const getStatusColor = (p) => !p.ip ? '#eab308' : p.online_status === 'Online' ? '#22c55e' : '#ef4444';
  const getStatusText = (p) => !p.ip ? 'DISPONÍVEL' : p.online_status?.toUpperCase() || 'OFFLINE';

  const healthPercent = useMemo(() => printers.length > 0 ? Math.round((printers.filter(p => p.online_status === 'Online').length / printers.length) * 100) : 0, [printers]);

  const tabTitles = { dashboard: 'Monitoramento', collectors: 'Coletores', estoque: 'Estoque', usuarios: 'Usuários' };

  if (!token) return (
    <div className="login-screen">
      <form onSubmit={handleLogin} className="login-card">
        <Printer size={32} />
        <h2>PrintManager</h2>
        <input className="login-input" placeholder="Usuário" value={username} onChange={e => setUsername(e.target.value)} />
        <input className="login-input" type="password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} />
        <button type="submit" className="login-btn">Entrar</button>
      </form>
    </div>
  );

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="logo"><Printer size={20} /> <span>PrintManager</span></div>
        <nav>
          {['dashboard', 'collectors', 'estoque', 'usuarios'].map(tab => (
            <button key={tab} className={`nav-item ${activeTab === tab ? 'active' : ''}`} onClick={() => setActiveTab(tab)}>
              {tab === 'dashboard' && <LayoutDashboard size={18} />}
              {tab === 'collectors' && <Database size={18} />}
              {tab === 'estoque' && <Activity size={18} />}
              {tab === 'usuarios' && <Users size={18} />}
              <span>{tabTitles[tab]}</span>
            </button>
          ))}
        </nav>
        <div className="user-info">
          <div className="user-avatar"><User size={16} /></div>
          <span className="user-name">Admin</span>
        </div>
        <button className="logout-btn" onClick={() => { localStorage.removeItem('token'); setToken(null); }}><LogOut size={16} /> <span>Sair</span></button>
      </aside>

      <main className="main-content">
        <div className="top-bar">
          <h1>{tabTitles[activeTab]}</h1>
          <div style={{ display: 'flex', gap: '8px' }}><Bell size={18} style={{ opacity: 0.5 }} /></div>
        </div>

        {activeTab === 'dashboard' && (
          <>
            <div className="metrics-grid">
              <div className="health-card">
                <div className="health-info">
                  <div className="health-percent">{healthPercent}%</div>
                  <div className="health-label">Saúde da Rede</div>
                </div>
                <ResponsiveContainer width={100} height={100}>
                  <PieChart>
                    <Pie 
                      data={[
                        { name: 'Online', value: printers.filter(p => p.online_status === 'Online').length },
                        { name: 'Offline', value: printers.filter(p => p.online_status === 'Offline').length },
                        { name: 'Backup', value: printers.filter(p => !p.ip).length }
                      ]} 
                      innerRadius={30} 
                      outerRadius={45} 
                      paddingAngle={3}
                      dataKey="value" 
                      stroke="none"
                    >
                      <Cell fill="#22c55e" /><Cell fill="#ef4444" /><Cell fill="#eab308" />
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#111', border: '1px solid #333', borderRadius: '6px', fontSize: '12px', color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <MetricCard title="Online" value={printers.filter(p => p.online_status === 'Online').length} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#22c55e'}} />} />
              <MetricCard title="Offline" value={printers.filter(p => p.online_status === 'Offline').length} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#ef4444'}} />} />
              <MetricCard title="Backup" value={printers.filter(p => !p.ip).length} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#eab308'}} />} />
            </div>
            
            <div className="add-form-card">
              <div className="add-form-header">Adicionar Impressora</div>
              <form onSubmit={async (e) => { e.preventDefault(); await axios.post(`${API}/printers`, form); loadPrinters(); setForm({ model:'', ip:'', serial:'', obs:'' }); }} className="add-form">
                <input className="input" placeholder="Modelo / Setor" value={form.model} onChange={e=>setForm({...form, model:e.target.value})} required/>
                <input className="input" placeholder="IP (opcional)" value={form.ip} onChange={e=>setForm({...form, ip:e.target.value})}/>
                <input className="input" placeholder="Serial" value={form.serial} onChange={e=>setForm({...form, serial:e.target.value})}/>
                <input className="input" placeholder="Obs" value={form.obs} onChange={e=>setForm({...form, obs:e.target.value})}/>
                <button type="submit" className="btn"><Plus size={16} /> Adicionar</button>
              </form>
            </div>

            <div className="filters-bar">
              <div className="search-box"><Search size={16} /><input className="search-input" placeholder="Buscar..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/></div>
              <div className="filter-buttons">
                {['all', 'online', 'offline', 'backup'].map(f => (
                  <button key={f} className={`filter-btn ${statusFilter === f ? 'active' : ''}`} onClick={() => setStatusFilter(f)}>{f === 'all' ? 'Todos' : f.charAt(0).toUpperCase() + f.slice(1)}</button>
                ))}
              </div>
            </div>

            <div className="items-grid">
              {filteredPrinters.map(p => (
                <div key={p.id} className="item-card" style={{ borderLeft: `3px solid ${getStatusColor(p)}` }}>
                  <div className="item-card-header">
                    <div>
                      <div className="item-name"><Printer size={16} /> {p.model}</div>
                      <div className="item-details">{p.ip || 'BACKUP'} • {p.serial || 'S/N'}</div>
                    </div>
                    <div className="item-actions">
                      <button className="action-btn" onClick={() => { setViewingEvents(p); loadEvents(p.id); }}><ClipboardList size={14} /></button>
                      <button className="action-btn" onClick={() => setEditingPrinter(p)}><Edit3 size={14} /></button>
                      <button className="action-btn delete" onClick={() => axios.delete(`${API}/printers/${p.id}`).then(loadPrinters)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  {p.obs && <div className="obs-text"><Info size={12} /> {p.obs}</div>}
                  <div className="item-status">
                    <div className="status-dot" style={{ background: getStatusColor(p) }}></div>
                    <span className="status-text" style={{ color: getStatusColor(p) }}>{getStatusText(p)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'collectors' && (
          <>
            <div className="metrics-grid">
              <MetricCard title="Total" value={collectorStats.total} icon={<Database size={18} />} />
              <MetricCard title="Ativo" value={collectorStats.Ativo || 0} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#22c55e'}} />} />
              <MetricCard title="Backup" value={collectorStats.Backup || 0} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#eab308'}} />} />
              <MetricCard title="Inativo" value={collectorStats.Inativo || 0} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#ef4444'}} />} />
              <MetricCard title="Manutenção" value={collectorStats.Manutenção || 0} icon={<div style={{width: 8, height: 8, borderRadius: '50%', background: '#888'}} />} />
            </div>

            <div className="header">
              <h2>Coletores de Dados</h2>
              <button className="btn" onClick={() => { setEditingCollector(null); setShowCollectorModal(true); setCollectorForm({ name: '', alcis_login: '', serial: '', mac: '', status: 'Ativo', purchase_date: '', location: '', modelo: '', lote_categoria: '', event: '' }); }}><Plus size={16} /> Novo</button>
            </div>

            <div className="filters-bar">
              <div className="search-box"><Search size={16} /><input className="search-input" placeholder="Buscar..." value={collectorSearch} onChange={e => setCollectorSearch(e.target.value)}/></div>
              <div className="filter-buttons">
                {['all', 'Ativo', 'Backup', 'Inativo', 'Manutenção'].map(f => (
                  <button key={f} className={`filter-btn ${collectorStatusFilter === f ? 'active' : ''}`} onClick={() => setCollectorStatusFilter(f)}>{f === 'all' ? 'Todos' : f}</button>
                ))}
              </div>
            </div>

            <div className="items-grid">
              {filteredCollectors.map(c => (
                <div key={c.id} className="item-card" style={{ borderLeft: `3px solid ${c.status === 'Ativo' ? '#22c55e' : c.status === 'Backup' ? '#eab308' : c.status === 'Manutenção' ? '#888' : '#ef4444'}` }}>
                  <div className="item-card-header">
                    <div>
                      <div className="item-name"><Database size={16} /> {c.name}</div>
                      <div className="item-details">{c.serial || 'S/N'} • {c.alcis_login || '-'}</div>
                      <div className="item-details">{c.mac || '-'} • {c.location || '-'}</div>
                    </div>
                    <div className="item-actions">
                      <button className="action-btn" onClick={() => { setViewingCollectorEvents(c); loadCollectorEvents(c.id); }}><ClipboardList size={14} /></button>
                      <button className="action-btn" onClick={() => { setEditingCollector(c); setShowCollectorModal(true); setCollectorForm({ name: c.name, alcis_login: c.alcis_login, serial: c.serial, mac: c.mac, status: c.status, purchase_date: c.purchase_date || '', location: c.location || '', modelo: c.modelo || '', lote_categoria: c.lote_categoria || '', event: '' }); }}><Edit3 size={14} /></button>
                      <button className="action-btn delete" onClick={() => handleDeleteCollector(c.id)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  {c.modelo && <div className="item-details">{c.modelo}</div>}
                  <div className="item-status">
                    <div className="status-dot" style={{ background: c.status === 'Ativo' ? '#22c55e' : c.status === 'Backup' ? '#eab308' : c.status === 'Manutenção' ? '#888' : '#ef4444' }}></div>
                    <span className="status-text" style={{ color: c.status === 'Ativo' ? '#22c55e' : c.status === 'Backup' ? '#eab308' : c.status === 'Manutenção' ? '#888' : '#ef4444' }}>{c.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {activeTab === 'estoque' && (
          <>
            <div className="header">
              <h2>Controle de Estoque</h2>
              <label className="btn btn-secondary"><FileUp size={16} /> Importar <input type="file" onChange={handleFileUpload} style={{ display: 'none' }} /></label>
            </div>
            
            <div className="stock-grid">
              <StockCard title="ETIQUETAS" data={stockData.labels} />
              <StockCard title="RIBBONS" data={stockData.ribbons} />
            </div>

            <div className="card" style={{ marginBottom: '24px' }}>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const tipo = e.target.tipo.value;
                const valE = parseInt(e.target.etiq.value) || 0;
                const valR = parseInt(e.target.rib.value) || 0;
                await axios.post(`${API}/stock/manual`, {
                  data_hora: e.target.data.value || new Date().toLocaleDateString('pt-BR'), mes: 'MANUAL', tipo_movimentacao: tipo,
                  etiqueta_entrada: tipo === 'Entrada' ? valE : 0, etiqueta_saida: tipo === 'Saída' ? valE : 0,
                  ribbon_entrada: tipo === 'Entrada' ? valR : 0, ribbon_saida: tipo === 'Saída' ? valR : 0
                });
                loadStock(); e.target.reset();
              }} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <select name="tipo" className="input" style={{ width: 'auto', minWidth: '120px' }}><option>Entrada</option><option>Saída</option></select>
                <input name="etiq" placeholder="Etiquetas" type="number" className="input" style={{ width: '120px' }} />
                <input name="rib" placeholder="Ribbons" type="number" className="input" style={{ width: '120px' }} />
                <input name="data" placeholder="DD/MM/AAAA" className="input" style={{ width: '140px' }} maxLength="10" onChange={e => e.target.value = handleDateMask(e.target.value)} />
                <button type="submit" className="btn">Lançar</button>
              </form>
            </div>

            <div className="card">
              <table>
                <thead><tr><th>Data</th><th>Tipo</th><th style={{textAlign:'center'}}>Etiquetas</th><th style={{textAlign:'center'}}>Ribbons</th><th style={{textAlign:'right'}}>Ações</th></tr></thead>
                <tbody>
                  {stockData.logs?.map(log => (
                    <tr key={log.id}>
                      <td>{log.data_hora}</td>
                      <td><span className={`badge ${log.tipo_movimentacao === 'Entrada' ? 'badge-entrada' : 'badge-saida'}`}>{log.tipo_movimentacao}</span></td>
                      <td style={{ textAlign: 'center', color: log.etiqueta_entrada > 0 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>{log.etiqueta_entrada > 0 ? `+${log.etiqueta_entrada}` : `-${log.etiqueta_saida}`}</td>
                      <td style={{ textAlign: 'center', color: log.ribbon_entrada > 0 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>{log.ribbon_entrada > 0 ? `+${log.ribbon_entrada}` : `-${log.ribbon_saida}`}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn-ghost" onClick={() => setEditingLog(log)}><Edit3 size={14} /></button>
                        <button className="btn-ghost" onClick={() => handleDeleteLog(log.id)}><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'usuarios' && (
          <>
            <div className="header">
              <h2>Usuários</h2>
              <button className="btn" onClick={() => { setEditingUser(null); setUserForm({ username: '', password: '' }); setShowUserModal(true); }}><Plus size={16} /> Novo</button>
            </div>
            <div className="card">
              <table>
                <thead><tr><th>ID</th><th>Usuário</th><th style={{textAlign:'right'}}>Ações</th></tr></thead>
                <tbody>
                  {users.map(user => (
                    <tr key={user.id}>
                      <td>{user.id}</td>
                      <td className="primary">{user.username}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn-ghost" onClick={() => { setEditingUser(user); setUserForm({ username: user.username, password: '' }); setShowUserModal(true); }}><Edit3 size={14} /></button>
                        <button className="btn-ghost" onClick={() => handleDeleteUser(user.id)}><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {viewingEvents && (
        <div className="modal-overlay" onClick={() => setViewingEvents(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3>{viewingEvents.model}</h3><button className="btn-ghost" onClick={() => setViewingEvents(null)}><X size={18} /></button></div>
            <form onSubmit={handleSaveEvent} style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
              <input className="input" placeholder="DD/MM/AAAA" value={editingEvent ? editingEvent.date : eventForm.date} onChange={e => editingEvent ? setEditingEvent({...editingEvent, date: handleDateMask(e.target.value)}) : setEventForm({...eventForm, date: handleDateMask(e.target.value)})} style={{ width: '100px' }} />
              <input className="input" placeholder="Descrição" value={editingEvent ? editingEvent.description : eventForm.description} onChange={e => editingEvent ? setEditingEvent({...editingEvent, description: e.target.value}) : setEventForm({...eventForm, description: e.target.value})} style={{ flex: 1 }} />
              <button type="submit" className="btn">{editingEvent ? <Save size={16} /> : <Plus size={16} />}</button>
            </form>
            <div className="events-list">
              {printerEvents.map(ev => (
                <div key={ev.id} className="event-item">
                  <div className="event-item-left"><span className="event-date">{ev.date}</span><span className="event-desc">{ev.description}</span></div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button className="btn-ghost" onClick={() => setEditingEvent(ev)}><Edit3 size={12} /></button>
                    <button className="btn-ghost" onClick={() => handleDeleteEvent(ev.id)}><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {editingPrinter && (
        <div className="modal-overlay" onClick={() => setEditingPrinter(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3>Editar</h3><button className="btn-ghost" onClick={() => setEditingPrinter(null)}><X size={18} /></button></div>
            <form onSubmit={handleSavePrinterEdit}>
              <div className="form-group"><label className="form-label">Modelo</label><input className="input" value={editingPrinter.model} onChange={e => setEditingPrinter({...editingPrinter, model: e.target.value})} /></div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">IP</label><input className="input" value={editingPrinter.ip} onChange={e => setEditingPrinter({...editingPrinter, ip: e.target.value})} /></div>
                <div className="form-group"><label className="form-label">Serial</label><input className="input" value={editingPrinter.serial} onChange={e => setEditingPrinter({...editingPrinter, serial: e.target.value})} /></div>
              </div>
              <div className="form-group"><label className="form-label">Obs</label><input className="input" value={editingPrinter.obs} onChange={e => setEditingPrinter({...editingPrinter, obs: e.target.value})} /></div>
              <button type="submit" className="btn" style={{ width: '100%', marginTop: '8px' }}>Salvar</button>
            </form>
          </div>
        </div>
      )}

      {editingLog && (
        <div className="modal-overlay" onClick={() => setEditingLog(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3>Editar</h3><button className="btn-ghost" onClick={() => setEditingLog(null)}><X size={18} /></button></div>
            <form onSubmit={handleSaveEdit}>
              <div className="form-group"><label className="form-label">Data</label><input className="input" value={editingLog.data_hora} onChange={e => setEditingLog({...editingLog, data_hora: handleDateMask(e.target.value)})} maxLength={10} /></div>
              <div className="form-group"><label className="form-label">Tipo</label><select className="input" value={editingLog.tipo_movimentacao} onChange={e => setEditingLog({...editingLog, tipo_movimentacao: e.target.value})}><option>Entrada</option><option>Saída</option></select></div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Etiquetas</label><input className="input" type="number" value={editingLog.tipo_movimentacao === 'Entrada' ? editingLog.etiqueta_entrada : editingLog.etiqueta_saida} onChange={e => setEditingLog({...editingLog, [editingLog.tipo_movimentacao === 'Entrada' ? 'etiqueta_entrada' : 'etiqueta_saida']: parseInt(e.target.value) || 0, [editingLog.tipo_movimentacao === 'Entrada' ? 'etiqueta_saida' : 'etiqueta_entrada']: 0})} /></div>
                <div className="form-group"><label className="form-label">Ribbons</label><input className="input" type="number" value={editingLog.tipo_movimentacao === 'Entrada' ? editingLog.ribbon_entrada : editingLog.ribbon_saida} onChange={e => setEditingLog({...editingLog, [editingLog.tipo_movimentacao === 'Entrada' ? 'ribbon_entrada' : 'ribbon_saida']: parseInt(e.target.value) || 0, [editingLog.tipo_movimentacao === 'Entrada' ? 'ribbon_saida' : 'ribbon_entrada']: 0})} /></div>
              </div>
              <button type="submit" className="btn" style={{ width: '100%', marginTop: '8px' }}>Salvar</button>
            </form>
          </div>
        </div>
      )}

      {showUserModal && (
        <div className="modal-overlay" onClick={() => setShowUserModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3>{editingUser ? 'Alterar Senha' : 'Novo Usuário'}</h3><button className="btn-ghost" onClick={() => setShowUserModal(false)}><X size={18} /></button></div>
            <form onSubmit={handleSaveUser}>
              {!editingUser && <div className="form-group"><label className="form-label">Usuário</label><input className="input" value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} /></div>}
              <div className="form-group"><label className="form-label">Senha</label><input className="input" type="password" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} /></div>
              <button type="submit" className="btn" style={{ width: '100%', marginTop: '8px' }}>Salvar</button>
            </form>
          </div>
        </div>
      )}

      {(showCollectorModal || editingCollector) && (
        <div className="modal-overlay" onClick={() => { setEditingCollector(null); setShowCollectorModal(false); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header"><h3>{editingCollector ? 'Editar' : 'Novo Coletor'}</h3><button className="btn-ghost" onClick={() => { setEditingCollector(null); setShowCollectorModal(false); }}><X size={18} /></button></div>
            <form onSubmit={handleSaveCollector}>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Nome</label><input className="input" value={collectorForm.name} onChange={e => setCollectorForm({...collectorForm, name: e.target.value})} required /></div>
                <div className="form-group"><label className="form-label">Status</label><select className="input" value={collectorForm.status} onChange={e => setCollectorForm({...collectorForm, status: e.target.value})}><option>Ativo</option><option>Backup</option><option>Inativo</option><option>Manutenção</option><option>Descarte</option></select></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Login ALCIS</label><input className="input" value={collectorForm.alcis_login} onChange={e => setCollectorForm({...collectorForm, alcis_login: e.target.value})} /></div>
                <div className="form-group"><label className="form-label">Serial</label><input className="input" value={collectorForm.serial} onChange={e => setCollectorForm({...collectorForm, serial: e.target.value})} /></div>
              </div>
              <div className="form-group"><label className="form-label">MAC</label><input className="input" value={collectorForm.mac} onChange={e => setCollectorForm({...collectorForm, mac: e.target.value})} /></div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Modelo</label><input className="input" value={collectorForm.modelo} onChange={e => setCollectorForm({...collectorForm, modelo: e.target.value})} /></div>
                <div className="form-group"><label className="form-label">Localização</label><input className="input" value={collectorForm.location} onChange={e => setCollectorForm({...collectorForm, location: e.target.value})} /></div>
              </div>
              {editingCollector && <div className="form-group"><label className="form-label">Nova Ocorrência</label><input className="input" value={collectorForm.event} onChange={e => setCollectorForm({...collectorForm, event: e.target.value})} placeholder="Descrição..." /></div>}
              <button type="submit" className="btn" style={{ width: '100%', marginTop: '8px' }}>Salvar</button>
            </form>
          </div>
        </div>
      )}

      {viewingCollectorEvents && (
        <div className="modal-overlay" onClick={() => { setViewingCollectorEvents(null); setEditingCollectorEvent(null); setCollectorEventForm(''); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3>{viewingCollectorEvents.name}</h3><button className="btn-ghost" onClick={() => { setViewingCollectorEvents(null); setEditingCollectorEvent(null); setCollectorEventForm(''); }}><X size={18} /></button></div>
            <form onSubmit={handleSaveCollectorEvent} style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
              <input className="input" placeholder="Descrição" value={collectorEventForm} onChange={e => setCollectorEventForm(e.target.value)} style={{ flex: 1 }} />
              <button type="submit" className="btn">{editingCollectorEvent ? <Save size={16} /> : <Plus size={16} />}</button>
            </form>
            <div className="events-list">
              {collectorEvents.map(ev => (
                <div key={ev.id} className="event-item">
                  <div className="event-item-left"><span className="event-date">{new Date(ev.event_date).toLocaleDateString('pt-BR')}</span><span className="event-desc">{ev.description}</span></div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button className="btn-ghost" onClick={() => { setEditingCollectorEvent(ev); setCollectorEventForm(ev.description); }}><Edit3 size={12} /></button>
                    <button className="btn-ghost" onClick={() => handleDeleteCollectorEvent(ev.id)}><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
