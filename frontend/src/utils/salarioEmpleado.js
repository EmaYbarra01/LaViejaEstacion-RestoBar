const SALARIOS_POR_CARGO = {
  SuperAdministrador: 1800000,
  Gerente: 1550000,
  'Encargado de Cocina': 1400000,
  EncargadoCocina: 1400000,
  Mozo: 1050000,
  Cajero: 1200000
};

export const getSalarioEmpleado = empleado => {
  const salario = Number(empleado?.salarioMensual ?? empleado?.salario ?? 0);
  if (Number.isFinite(salario) && salario > 0) return salario;
  return SALARIOS_POR_CARGO[empleado?.cargo] || 0;
};
