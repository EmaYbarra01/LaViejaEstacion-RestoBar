import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField
} from '@mui/material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LockResetIcon from '@mui/icons-material/LockReset';
import { getAllUsers, resetUserPassword } from '../helpers/queriesUsuarios';
import './AdminPage.css';
import './AdminPasswordResets.css';

const temporaryPassword = () => {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Este navegador no permite generar una clave temporal segura.');
  }

  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
};

const AdminPasswordResets = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savedPassword, setSavedPassword] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    getAllUsers()
      .then(data => {
        if (active) setUsers(data);
      })
      .catch(error => {
        if (active) {
          setLoadError(error.response?.data?.mensaje || 'No se pudo cargar la lista de usuarios.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return users;
    return users.filter(user => (
      `${user.nombreCompleto} ${user.email} ${user.rol}`.toLocaleLowerCase().includes(query)
    ));
  }, [search, users]);

  const openReset = user => {
    setSelectedUser(user);
    setNewPassword('');
    setConfirmPassword('');
    setSavedPassword('');
    setModalError('');
    setModalSuccess('');
    setCopied(false);
  };

  const closeReset = () => {
    if (submitting) return;
    setSelectedUser(null);
    setNewPassword('');
    setConfirmPassword('');
    setSavedPassword('');
    setModalError('');
    setModalSuccess('');
    setCopied(false);
  };

  const handleGeneratePassword = () => {
    try {
      const password = temporaryPassword();
      setNewPassword(password);
      setConfirmPassword(password);
      setModalError('');
      setModalSuccess('');
    } catch (error) {
      setModalError(error.message);
    }
  };

  const handleSubmit = async event => {
    event.preventDefault();
    const passwordBytes = new TextEncoder().encode(newPassword).length;
    if (newPassword.length < 6 || passwordBytes > 72) {
      setModalError('La contraseña debe tener al menos 6 caracteres y no superar 72 bytes.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    setModalError('');
    try {
      const result = await resetUserPassword(selectedUser.id, newPassword);
      setSavedPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setModalSuccess(result.mensaje || 'Contraseña restablecida correctamente.');
    } catch (error) {
      setModalError(error.response?.data?.mensaje || 'No se pudo restablecer la contraseña.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPassword = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('El portapapeles no está disponible en este navegador.');
      }
      await navigator.clipboard.writeText(savedPassword);
      setCopied(true);
      setModalError('');
    } catch (error) {
      setModalError(error.message || 'No se pudo copiar la contraseña.');
    }
  };

  return (
    <section className="admin-page admin-password-resets">
      <header className="password-resets-heading">
        <div>
          <span className="password-resets-eyebrow">Administración de cuentas</span>
          <h1>Usuarios y contraseñas</h1>
          <p>Consultá el estado de cada cuenta y asigná una nueva contraseña cuando sea necesario.</p>
        </div>
        <Chip
          className="password-resets-count"
          label={`${users.length} ${users.length === 1 ? 'usuario' : 'usuarios'}`}
        />
      </header>

      <div className="password-resets-card">
        <div className="password-resets-toolbar">
          <div>
            <h2>Usuarios registrados</h2>
            <p>Las contraseñas actuales nunca se muestran.</p>
          </div>
          <TextField
            className="password-resets-search"
            label="Buscar usuario"
            placeholder="Nombre, correo o rol"
            value={search}
            onChange={event => setSearch(event.target.value)}
            size="small"
            inputProps={{ 'aria-label': 'Buscar usuarios por nombre, correo o rol' }}
          />
        </div>

        {loadError && <div className="password-resets-alert error" role="alert">{loadError}</div>}
        {loading ? (
          <div className="password-resets-state" role="status">
            <CircularProgress size={26} />
            <span>Cargando usuarios...</span>
          </div>
        ) : !loadError && (
          <div className="password-resets-table-wrap">
            <table className="password-resets-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo electrónico</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Acción</th>
                </tr>
              </thead>
              <tbody>
                {visibleUsers.length === 0 ? (
                  <tr>
                    <td className="password-resets-empty" colSpan={5}>
                      {users.length ? 'No hay usuarios que coincidan con la búsqueda.' : 'No hay usuarios registrados.'}
                    </td>
                  </tr>
                ) : visibleUsers.map(user => (
                  <tr key={user.id}>
                    <td data-label="Nombre">{user.nombreCompleto}</td>
                    <td data-label="Correo electrónico">{user.email}</td>
                    <td data-label="Rol">{user.rol}</td>
                    <td data-label="Estado">
                      <span className={`password-resets-status ${user.activo ? 'active' : 'inactive'}`}>
                        {user.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td data-label="Acción">
                      <Button
                        className="password-resets-action"
                        variant="contained"
                        startIcon={<LockResetIcon />}
                        onClick={() => openReset(user)}
                      >
                        Restablecer
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(selectedUser)}
        onClose={closeReset}
        fullWidth
        maxWidth="sm"
        aria-labelledby="password-reset-dialog-title"
        className="password-reset-dialog"
      >
        <form onSubmit={handleSubmit}>
          <DialogTitle id="password-reset-dialog-title">Restablecer contraseña</DialogTitle>
          <DialogContent className="password-reset-dialog-content">
            {selectedUser && (
              <p className="password-reset-user">
                Cuenta: <strong>{selectedUser.nombreCompleto}</strong> · {selectedUser.email}
              </p>
            )}

            {modalError && <div className="password-resets-alert error" role="alert">{modalError}</div>}
            {modalSuccess ? (
              <div className="password-reset-result" role="status">
                <div className="password-resets-alert success">{modalSuccess}</div>
                <label htmlFor="saved-temporary-password">Nueva contraseña (copiala ahora)</label>
                <div className="password-reset-copy-row">
                  <TextField
                    id="saved-temporary-password"
                    value={savedPassword}
                    fullWidth
                    size="small"
                    inputProps={{ readOnly: true, 'aria-label': 'Nueva contraseña para copiar' }}
                  />
                  <Button
                    className="password-resets-secondary"
                    variant="outlined"
                    startIcon={<ContentCopyIcon />}
                    type="button"
                    onClick={handleCopyPassword}
                  >
                    {copied ? 'Copiada' : 'Copiar'}
                  </Button>
                </div>
                <small>Este valor solo estará disponible mientras el diálogo permanezca abierto.</small>
              </div>
            ) : (
              <div className="password-reset-fields">
                <TextField
                  label="Nueva contraseña"
                  type="password"
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  fullWidth
                  required
                  inputProps={{ minLength: 6, maxLength: 72, 'aria-label': 'Nueva contraseña' }}
                />
                <Button
                  className="password-resets-secondary"
                  variant="outlined"
                  startIcon={<AutorenewIcon />}
                  type="button"
                  onClick={handleGeneratePassword}
                  disabled={submitting}
                >
                  Generar temporal
                </Button>
                <TextField
                  label="Confirmar contraseña"
                  type="password"
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  fullWidth
                  required
                  inputProps={{ minLength: 6, maxLength: 72, 'aria-label': 'Confirmar contraseña' }}
                />
                <small>La contraseña debe tener al menos 6 caracteres y no superar 72 bytes.</small>
              </div>
            )}
          </DialogContent>
          <DialogActions>
            <Button className="password-resets-secondary" type="button" onClick={closeReset} disabled={submitting}>
              {modalSuccess ? 'Cerrar' : 'Cancelar'}
            </Button>
            {!modalSuccess && (
              <Button
                className="password-resets-action"
                type="submit"
                variant="contained"
                disabled={submitting}
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <LockResetIcon />}
              >
                {submitting ? 'Guardando...' : 'Guardar contraseña'}
              </Button>
            )}
          </DialogActions>
        </form>
      </Dialog>
    </section>
  );
};

export default AdminPasswordResets;
