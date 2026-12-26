// 官网演练地址单独运行，刷新即可重来，不覆盖访客的一般操作。
const exercise = new URLSearchParams(location.search).get('demo');
const guided = ['oxygen','fault'].includes(exercise);
if (guided) {
  const memory = new Map();
  window.FarmStore = { getItem:key=>memory.get(key)??null, setItem:(key,value)=>memory.set(key,value), removeItem:key=>memory.delete(key) };
}
