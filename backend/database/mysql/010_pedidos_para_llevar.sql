USE la_vieja_estacion;
SET time_zone = '+00:00';

ALTER TABLE pedidos_publicos
 MODIFY tipo_pedido ENUM('Local','Para llevar','Domicilio') NOT NULL;
