import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  esCategoriaBebida,
  esPedidoSoloBebidas,
  filtrarPedidoParaCocina
} from '../../src/services/mysql/categorias.js';

test('clasifica las dos categorías de bebidas de forma insensible a espacios y mayúsculas',()=>{
  assert.equal(esCategoriaBebida('Bebidas'),true);
  assert.equal(esCategoriaBebida(' Bebidas Alcohólicas '),true);
  assert.equal(esCategoriaBebida('Comidas'),false);
});

test('detecta pedidos solo de bebidas y no trata un pedido vacío como bebida',()=>{
  assert.equal(esPedidoSoloBebidas([{categoria:'Bebidas'},{categoria:'Bebidas Alcohólicas'}]),true);
  assert.equal(esPedidoSoloBebidas([{categoria:'Bebidas'},{categoria:'Comidas'}]),false);
  assert.equal(esPedidoSoloBebidas([]),false);
});

test('quita renglones de bebidas en comandas mixtas y excluye las que solo tienen bebidas',()=>{
  const pedido={
    id:'42',
    productos:[
      {producto:{categoria:'Bebidas'},nombre:'Agua'},
      {producto:{categoria:'Comidas'},nombre:'Milanesa'}
    ]
  };
  const pedidoCocina=filtrarPedidoParaCocina(pedido);

  assert.deepEqual(pedidoCocina.productos.map((item)=>item.nombre),['Milanesa']);
  assert.equal(filtrarPedidoParaCocina({...pedido,productos:[pedido.productos[0]]}),null);
});
