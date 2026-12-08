import "./a11y"
import { installIndicator } from "./indicator"
import { ContextElement } from "./contextElement"
import { PageBridge } from "./pageBridge"

installIndicator()
ContextElement.install()
PageBridge.install()
