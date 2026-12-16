/**
 * Parameter Validator — Shared validation for all handler execute() entry points.
 * Provides clear, actionable error messages when parameters are missing or invalid.
 */

import { ToolResponse } from '../../../types';

export interface ActionDef {
    required?: string[];
    optional?: string[];
    enums?: Record<string, string[]>;
}

/**
 * Generate a tool_guide hint for error messages.
 */
export function guideHint(handlerName: string, actionName?: string): string {
    const query = actionName ? `${handlerName}.${actionName}` : handlerName;
    return `Tip: call cocos_knowledge with {action:"tool_guide", query:"${query}"}.`;
}

/**
 * Common action name aliases — auto-correct AI's guessed action names.
 */
const ACTION_ALIASES: Record<string, Record<string, string>> = {
    node: {
        get_info: 'info',
        get_node: 'info',
        node_info: 'info',
        node_tree: 'tree',
    },
    component: {
        get_properties: 'info',
        get_info: 'info',
        properties: 'info',
        component_info: 'info',
    },
    scene: {
        get_info: 'get_info',
    },
    prefab: {},
};

/**
 * Validate handler arguments against an action parameter map.
 * Returns a ToolResponse error if validation fails, or null if args are valid.
 */
export function validateArgs(
    args: any,
    handlerName: string,
    actionParamMap: Record<string, ActionDef>
): ToolResponse | null {
    let actionField = args.action ?? args.topic;

    // Missing action/topic
    if (actionField === undefined || actionField === null || actionField === '') {
        const validActions = Object.keys(actionParamMap);
        return {
            success: false,
            error: `Missing "action". Valid actions: ${validActions.join(', ')}`,
            instruction: `Usage: cocos_${handlerName}(action:<action_name>, ...params). ${guideHint(handlerName)}`
        };
    }

    // Auto-correct aliased action names
    const aliases = ACTION_ALIASES[handlerName];
    if (aliases && aliases[actionField] && !actionParamMap[actionField]) {
        const corrected = aliases[actionField];
        if (actionParamMap[corrected]) {
            actionField = corrected;
            if (args.action) args.action = corrected;
            if (args.topic) args.topic = corrected;
        }
    }

    // Unknown action
    const def = actionParamMap[actionField];
    if (!def || typeof actionField !== 'string' || !Object.prototype.hasOwnProperty.call(actionParamMap, actionField)) {
        const validActions = Object.keys(actionParamMap);
        return {
            success: false,
            error: `Unknown action "${actionField}". Valid actions: ${validActions.join(', ')}`,
            instruction: `Usage: cocos_${handlerName}(action:<valid_action>, ...params). ${guideHint(handlerName)}`
        };
    }

    // Check required parameters
    if (def.required && def.required.length > 0) {
        const missing = def.required.filter(p => args[p] === undefined || args[p] === null || args[p] === '');
        if (missing.length > 0) {
            const paramList = def.required.map(p => {
                const enumValues = def.enums?.[p];
                return enumValues ? `${p}:<${enumValues.join('|')}>` : `${p}:<value>`;
            }).join(', ');

            const missingDesc = missing.map(p => {
                const enumValues = def.enums?.[p];
                return enumValues ? `"${p}" (valid values: ${enumValues.join(', ')})` : `"${p}"`;
            }).join(', ');

            return {
                success: false,
                error: `Missing required parameter ${missingDesc} for action "${actionField}".`,
                instruction: `Usage: cocos_${handlerName}(action:"${actionField}", ${paramList}). ${guideHint(handlerName, actionField)}`
            };
        }
    }

    // Check enum values
    if (def.enums) {
        for (const [param, validValues] of Object.entries(def.enums)) {
            const val = args[param];
            if (val !== undefined && val !== null && val !== '' && !validValues.includes(String(val))) {
                return {
                    success: false,
                    error: `Invalid value "${val}" for "${param}". Valid values: ${validValues.join(', ')}`,
                    instruction: `Usage: cocos_${handlerName}(action:"${actionField}", ${param}:<${validValues.join('|')}>). ${guideHint(handlerName, actionField)}`
                };
            }
        }
    }

    return null; // Validation passed
}
