import {
  clearAllTimers,
  convert2Bool,
  escHtml,
  cleanupHtml,
  HandlerFactory,
  insertPositions,
  IS,
  isNonEmptyString,
  maybe,
  PopupFactory,
  proxyWrapper,
  randomString,
  resolveEventTypeParameter,
  selectedFactoryHelpers,
  styleFactory,
  systemLog,
  tagFNFactory as $T,
  tagLib,
  toCamelcase,
} from "./JQxUtilities.js";
import allMethodsFactory from "./JQxInstanceMethods.js";

let instanceGetters, instanceMethods;
const {
  isComment, isText, isHtmlString, isArrayOfHtmlElements, isArrayOfHtmlStrings,
  ElemArray2HtmlString, cssRuleEdit, addFn
} = selectedUtilitiesFactory();
const customs = createCustomStaticMethodFactory();

export { proxify, addJQxStaticMethods, customs };

function selectedUtilitiesFactory() {
   return {
    ...selectedFactoryHelpers(),
    addFn: addInstanceMethodOrGetter };
}

function addInstanceMethodOrGetter(name, extensionMethod, isGetter) {
  name = name?.trim();
  if (!isNonEmptyString(name) || !IS(extensionMethod, Function) ) {
    return systemLog.error("JQx.fn: method invalid parameter(s)");
  }
  switch(!!isGetter) {
    case true: instanceGetters[name] = self => extensionMethod(self); break;
    default: instanceMethods[name] = (self, ...params) => extensionMethod(self, ...params);
  }
  return systemLog.log(`JQx: added instance extension ${isGetter ? `getter` : `function`} [${name}]`);
}

function proxify(instance) {
  return new Proxy(
    instance, { get: (target, key) => proxyTrapFactory(target, key, instance) }
  );
}

function maybeReProxify(method, instance, isGetter = false) {
  instance = !!instance[Symbol.proxy] ? instance : proxify(instance);
  const returnValue = function(...args) { return method(instance, ...args); }
  return isGetter ? returnValue() : returnValue;
}

function proxyReporter(instance) {
  return `Proxy for JQx${instance.collection.length < 1 ? ` (empty)` : ``} instance`;
}

function proxyTrapFactory(JQxtarget, key, instance) {
  switch(true) {
    case key === Symbol.proxy: return proxyReporter(instance);
    case typeof key === `symbol`: return maybe({trial: () => JQxtarget[key], whenError: () => JQxtarget });
    case !Number.isNaN(+key) && typeof +key === `number`: return JQxtarget.collection?.[key] || undefined;
    case (instanceGetters.hasOwnProperty(key)): return maybeReProxify(instanceGetters[key], instance, true);
    case (instanceMethods.hasOwnProperty(key)): return maybeReProxify(instanceMethods[key], instance);
    default: return Reflect.get(JQxtarget, key);
  }
}

function addJQxStaticMethods(jqx) {
  const { factoryExtensions, instanceExtensions } = allMethodsFactory(jqx);
  instanceGetters = factoryExtensions;
  instanceMethods = instanceExtensions;
  
  for (const [key, descriptor] of
      Object.entries(Object.getOwnPropertyDescriptors(staticMethodsFactory(jqx)))) {
    Object.defineProperty(jqx, key, descriptor);
  }

  return jqx;
}

function tagAndAttributeAllowances(jqx) {
  return {
    allowTags(tagName) {
      const isWebComponent = /-/.test(tagName);
      tagLib.allowTag(tagName);
      
      if (isWebComponent) {
        const kebabCasedTagName = tagName;
        $T[kebabCasedTagName];
        tagName =  isWebComponent
          ? toCamelcase(tagName) : tagName.toLowerCase();
        tagLib.allowTag(tagName)
        tagLib.allowTag(kebabCasedTagName);
      }
      
    },
    prohibitTags(tagName) {
      const isWebComponent = /-/.test(tagName);
      tagLib.prohibitTag(tagName);
      if (isWebComponent) { tagLib.prohibitTag(toCamelcase(tagName)); }
    }
  }
}

function allowOrProhibitFactory(jqx) {
  const allowOrProhibit = tagAndAttributeAllowances(jqx);
  return {
    allowTags: function(...tags) {
      for (const tag of tags) { allowOrProhibit.allowTags(tag); }
      setTimeout(_ => systemLog.log(`JQx: tags allowed => ${tags.join(`, `)}`));
    },
    prohibitTags: function(...tags) {
      for (const tag of tags) { allowOrProhibit.prohibitTags(tag); }
      setTimeout(_ => systemLog.log(`JQx: tags prohibited => ${tags.join(`, `)}`));
    },
    allowAttributes(...attributes) {
      for (const attribute of attributes) { tagLib.allowAttributes(attribute); }
      setTimeout(_ => systemLog.log(`JQx: attributes allowed => ${attributes.join(`, `)}`));
    },
    prohibitAttributes(...attributes) {
      for (const attribute of attributes) { tagLib.prohibitAttributes(attribute); }
      setTimeout(_ => systemLog.log(`JQx: attributes prohibited => ${attributes.join(`, `)}`));
    }
  }
}

function cssRemove(...rules) {
  if (rules.length === 1) {
    const ruleStr = String(rules.shift().trim());
    rules = !ruleStr.startsWith(`!`)
      ? ruleStr.split(`,`).map(v => v.trim())
      : [ruleStr.slice(1, -1)];
  }

  for (const rule of rules.map(rule => rule.startsWith(`!`) ? rule.slice(1, -1) : rule)) {
    cssRuleEdit(rule, {removeRule: 1});
  }
}

function virtualFactory(jqx) {
  return function(html, root, position) {
    root = root?.isJQx ? root?.[0] : root;
    position = position && Object.values(insertPositions).find(pos => position === pos);
    const virtualElem = jqx(html, document.createElement(`br`));
    if (root && !IS(root, HTMLBRElement)) {
      for (const elem of virtualElem.collection) {
        position ? root.insertAdjacentElement(position, elem) : root.append(elem);
      }
    }
    return virtualElem;
  }
}

function combineObjectSources(...sources) {
  const result = {};
  for (const source of sources) {
    const descriptors = Object.getOwnPropertyDescriptors(source);
    for (const [key, descriptor] of Object.entries(descriptors)) {
      !(key in result) && Object.defineProperty(result, key, {...descriptor, enumerable: false});
    }
  }
  return result;
}


function defaultStaticMethodsFactory(jqx) {
  return staticMethodsFactory(jqx);
}

function delegateFactory(listen) {
  return function(type, selector, ...listeners) {
    if (IS(selector, Function)) {
      listeners.push(selector);
      selector = undefined;
    }

    listen({type, selector: selector, handlers: listeners});
  }
}

function delegateCaptureFactory(handlerWrapper) {
  return function(spec) {
    let {type, types, origin, selector, handler, handlers, node, name, capture, once, about} = spec;
    // <legacy>
    handler = handlers || handler;
    type = types || type;
    selector = origin || selector;
    // </legacy>
    const typesResolved = resolveEventTypeParameter(type);
    const specifiedName = name;
    handler = IS(handler, Function) ? [handler] : handler;
    const params = {
      type: typesResolved, selector: selector || origin, capture,
      name: specifiedName, once, node, about };
    
    switch(true) {
      case IS(typesResolved, Array) && typesResolved.length > 0:
        for (const type of typesResolved) {
          params.type = type;
          assignListeners(handler, params, handlerWrapper);
        }
        break;
      default: return assignListeners(handler, params, handlerWrapper);
    }
  }
}

function assignListeners(handlerFns, params, handlerWrapper) {
  for (const handler of handlerFns) {
    handlerWrapper.listen({...params, handler});
  }
}

function getNamedListenerFactory(jqx) {
  return function(type, name) {
    type = isNonEmptyString(type) && type || null;
    name = isNonEmptyString(name) && name || null;
    return name && type ? jqx.listenerStore[type]?.[name] : null;
  };
}

function popupGetter(jqx) {
  if (!jqx.activePopup) {
    jqx.activePopup = PopupFactory(jqx);
  }
  return jqx.activePopup;
}

function getSelectedStaticMethods(jqx) {
  const editCssRule = (ruleOrSelector, ruleObject) => cssRuleEdit(ruleOrSelector, ruleObject);
  const createStyle = function(id) {return styleFactory({createWithId: id || `jqx${randomString()}`}); };
  const editCssRules = function(...rules) { for (const rule of rules) { cssRuleEdit(rule); } };
  const allowProhibit = allowOrProhibitFactory(jqx);
  const handlerWrapper = HandlerFactory(jqx);
  const capturedHandling = delegateCaptureFactory(handlerWrapper);
  const log = (...line) => systemLog.on.log(...line).off;
  const warn = (...line) => systemLog.on.warn(...line).off;
  const error = (...line) => systemLog.on.error(...line).off;
  return {
    editCssRule, createStyle, editCssRules, allowProhibit, handle: capturedHandling, capturedHandling,
    log, warn, error, handlerWrapper
  };
}

function createCustomStaticMethodFactory() {
  const customFns = {};
  
  return {
    create({name, method, isGetter} = {}) {
      const {nameOk, methodOk} = checkParams(name, method);
      if (!!nameOk) {
        const descriptr = !!isGetter
          ? { get() { return method } }
          : { value(...args) { return methodOk(...args); } };
        return Object.defineProperty(customFns, nameOk, descriptr);
      }
    },
    hasKey(key) { return Object.hasOwn(customFns, key); },
    getMethod(key) {
      return Object.getOwnPropertyDescriptor(customFns, key).get
        ? customFns[key]() : customFns[key]; },
  }
  
  function checkParams(name, method) {
    name = typeof name === `string` && name.length > 1 ? name : method?.name !== `method` && method?.name;
    if (!!!name || typeof method !== 'function') {
      const msg = `${name ? `name ok` : `no name`}${
        method && typeof method === `function` ? `, method ok` : `, no/invalid method`}`;
      systemLog.error(`JQx: staticFn insufficient parameters (${msg})`);
      return {};
    }
    return !customFns[name] ? {nameOk: name, methodOk: method} : {};
  }
}

function staticMethodsFactory(jqx) {
  const {
    editCssRule, createStyle, editCssRules, allowProhibit, handle,
    capturedHandling, log, warn, error, handlerWrapper
  } = getSelectedStaticMethods(jqx);
  const getNamedListener = getNamedListenerFactory(jqx);
  let activePopup;
  
  return Object.freeze({
    log,
    warn,
    error,
    editCssRules,
    createStyle,
    editStylesheet: createStyle,
    editCssRule,
    escHtml,
    logger: systemLog,
    proxyWrapper,
    text(str, isComment = false) {
      isComment && jqx.allowTags(`#comment`);
      const elem = isComment ? jqx.comment(str) : document.createTextNode(str);
      jqx.prohibitTags(`#comment`);
      return elem;
    },
    node(selector, root = document) { return root.querySelector(selector, root); },
    nodes(selector, root = document) { return [...root.querySelectorAll(selector, root)]; },
    clearAllTimers,
    staticFn({name, method, isGetter} = {}) { customs.create({name, method, isGetter}); },
    set activePopup(value) { activePopup = value; },
    get activePopup() { return activePopup; },
    get HTMLSanitizer() { return cleanupHtml; },
    get toBool() { return convert2Bool; },
    get getNamedListener() { return getNamedListener; },
    get virtual() { return virtualFactory(jqx); },
    get allowTag() { return allowProhibit.allowTags; },
    get allowTags() { return allowProhibit.allowTags; },
    get prohibitTag() { return allowProhibit.prohibitTags; },
    get prohibitTags() { return allowProhibit.prohibitTags; },
    get allowAttributes() { return allowProhibit.allowAttributes; },
    get prohibitAttributes() { return allowProhibit.prohibitAttributes; },
    get removeCssRule() { return cssRemove; },
    get removeCssRules() { return cssRemove; },
    get delegate()  { return delegateFactory(capturedHandling); },
    get delegateCaptured() { return capturedHandling; } ,
    get handle() { return  capturedHandling; },
    get listen() { return handlerWrapper.listen; },
    get lenient() { /*deprecated*/ return `deprecated, use allow-/prohibitTags` },
    get at() { return insertPositions; },
    get setStyle() { /*deprecated*/ return editCssRule; },
    get fn() { return addFn; },
    get Popup() { return popupGetter(jqx) },
    get IS() { return IS; },
    get listenerStore() { return handlerWrapper.ListenerStore; },
  });
}
