import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
    let disposable = vscode.commands.registerCommand('jsonPathCopier.copyPath', () => {
        const editor = vscode.window.activeTextEditor;
        
        if (!editor) {
            vscode.window.showErrorMessage('No active editor found');
            return;
        }

        const document = editor.document;
        const selection = editor.selection;
        const cursorPosition = selection.active;
        const offset = document.offsetAt(cursorPosition);

        try {
            const jsonText = document.getText();
            
            // Validate JSON first
            JSON.parse(jsonText);

            // Find the key path at cursor position
            const path = findKeyPathAtOffset(jsonText, offset);

            if (path) {
                // Copy to clipboard
                vscode.env.clipboard.writeText(path);
                vscode.window.showInformationMessage(`Copied path: ${path}`);
            } else {
                vscode.window.showErrorMessage('Could not determine JSON path. Please place cursor on a key name.');
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            vscode.window.showErrorMessage(`Invalid JSON: ${errorMessage}`);
        }
    });

    context.subscriptions.push(disposable);
}

function findKeyPathAtOffset(jsonText: string, targetOffset: number): string | null {
    const path: string[] = [];
    const depthStack: number[] = []; // Track depth of each key in path
    let inString = false;
    let escapeNext = false;
    let keyStart: number | null = null;
    let braceDepth = 0;

    for (let i = 0; i < jsonText.length && i <= targetOffset + 100; i++) {
        const char = jsonText[i];

        if (escapeNext) {
            escapeNext = false;
            continue;
        }

        if (char === '\\') {
            escapeNext = true;
            continue;
        }

        if (char === '"') {
            inString = !inString;
            if (inString) {
                keyStart = i + 1;
            } else if (keyStart !== null) {
                const keyEnd = i;
                const stringValue = jsonText.substring(keyStart, keyEnd);
                
                // Check if cursor is on this string
                const isCursorOnKey = targetOffset >= keyStart - 1 && targetOffset <= keyEnd + 1;
                
                // Check if this is a key (followed by colon)
                let j = i + 1;
                while (j < jsonText.length && /\s/.test(jsonText[j])) {
                    j++;
                }
                
                if (j < jsonText.length && jsonText[j] === ':') {
                    // This is a key at current braceDepth
                    const keyDepth = braceDepth;
                    
                    // Remove all keys at the same depth or deeper (siblings and their children)
                    // Keep only parent keys (at shallower depth)
                    while (path.length > 0 && depthStack.length > 0 && 
                           depthStack[depthStack.length - 1] >= keyDepth) {
                        path.pop();
                        depthStack.pop();
                    }
                    
                    // Add this key
                    path.push(stringValue);
                    depthStack.push(keyDepth);
                    
                    // If cursor is on this key, return immediately
                    if (isCursorOnKey) {
                        return path.join('.');
                    }
                }
                
                keyStart = null;
            }
            continue;
        }

        if (!inString) {
            if (char === '{') {
                braceDepth++;
            } else if (char === '}') {
                // When closing an object, remove the key at this depth (if any)
                // The key at this depth is the one that opened this object
                if (path.length > 0 && depthStack.length > 0 && 
                    depthStack[depthStack.length - 1] === braceDepth) {
                    path.pop();
                    depthStack.pop();
                }
                braceDepth--;
            }
        }
    }

    return null;
}

export function deactivate() {}
