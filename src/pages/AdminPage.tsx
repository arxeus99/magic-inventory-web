import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { apiClient } from "../lib/apiClient";
import { formatDate } from "../lib/format";

export function AdminPage() {
  const queryClient = useQueryClient();

  const usersQuery = useQuery({ queryKey: ["admin-users"], queryFn: () => apiClient.listUsers() });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteUser(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <div>
      <h1>Administración</h1>
      <p className="card-meta">Usuarios registrados en Magic Inventory.</p>

      {usersQuery.isLoading && <LoadingState label="Cargando usuarios…" />}
      {usersQuery.isError && <ErrorState message="No se pudo cargar la lista de usuarios." />}
      {deleteMutation.isError && <ErrorState message="No se pudo eliminar el usuario." />}

      {usersQuery.data && (
        <div className="card-surface" style={{ marginTop: "1.25rem" }}>
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Email</th>
                <th>Verificado</th>
                <th>Alta</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {usersQuery.data.users.map((user) => (
                <tr key={user.id}>
                  <td className="cell-primary">
                    <div className="card-name">{user.username}</div>
                  </td>
                  <td className="card-meta" data-label="Email">
                    {user.email}
                  </td>
                  <td data-label="Verificado">{user.emailVerified ? "✓" : "—"}</td>
                  <td className="card-meta" data-label="Alta">
                    {formatDate(user.createdAt)}
                  </td>
                  <td className="cell-actions">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (confirm(`¿Eliminar la cuenta de "${user.username}" (${user.email})? Se borrará también su inventario, buscados y mazos.`)) {
                          deleteMutation.mutate(user.id);
                        }
                      }}
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
